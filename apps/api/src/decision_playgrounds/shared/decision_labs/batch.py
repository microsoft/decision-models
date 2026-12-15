import asyncio
import hashlib
import json
import logging
import sqlite3
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from uuid import UUID

from fastapi import Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field, model_validator

from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.core.http import track_pi_calls
from decision_playgrounds.core.spec import Questions

logger = logging.getLogger(__name__)


class BatchItem(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: UUID
    state: dict[str, Any]


class BatchRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    execution_id: UUID
    items: list[BatchItem] = Field(min_length=1, max_length=16)
    questions: Questions | None = None

    @model_validator(mode="after")
    def bounded_batch(self):
        if len({item.id for item in self.items}) != len(self.items):
            raise ValueError("Batch item IDs must be unique.")
        if any(len(json.dumps(item.state, allow_nan=False)) > 32_000 for item in self.items):
            raise ValueError("Each state must not exceed 32,000 characters.")
        if len(self.model_dump_json()) > 256_000:
            raise ValueError("Batches must not exceed 256,000 characters.")
        return self


@dataclass
class BatchRun:
    changed: asyncio.Event = field(default_factory=asyncio.Event)
    task: asyncio.Task[None] | None = None


class LocalBatches:
    """Persist admission before dispatch so reconnects never repeat model calls."""

    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(path)
        self.db.execute(
            "CREATE TABLE IF NOT EXISTS executions "
            "(id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, results TEXT NOT NULL)"
        )
        self.db.commit()
        self.runs: dict[str, BatchRun] = {}
        self.slots = asyncio.Semaphore(4)

    async def close(self):
        tasks = [run.task for run in self.runs.values() if run.task is not None]
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        self.db.close()

    def results(self, execution_id: str) -> dict[str, Any]:
        row = self.db.execute(
            "SELECT results FROM executions WHERE id=?", (execution_id,)
        ).fetchone()
        return json.loads(row[0])

    def stream(self, payload: BatchRequest, profile_id: str, evaluate):
        execution_id = str(payload.execution_id)
        fingerprint = hashlib.sha256(
            json.dumps(
                {"profile": profile_id, **payload.model_dump(mode="json")},
                sort_keys=True,
                allow_nan=False,
            ).encode()
        ).hexdigest()
        row = self.db.execute(
            "SELECT fingerprint FROM executions WHERE id=?", (execution_id,)
        ).fetchone()
        if row:
            if row[0] != fingerprint:
                raise ServiceError(409, "This execution ID belongs to a different batch.")
        else:
            if len(self.runs) >= 4:
                raise ServiceError(429, "Four batches are already running. Wait and retry.")
            if self.db.execute("SELECT COUNT(*) FROM executions").fetchone()[0] >= 1000:
                raise ServiceError(
                    429,
                    "Local batch history is full. Stop the app and archive "
                    ".local/batches.sqlite3 before starting new executions.",
                )
            self.db.execute(
                "INSERT INTO executions VALUES (?, ?, '{}')", (execution_id, fingerprint)
            )
            self.db.commit()
            run = BatchRun()
            self.runs[execution_id] = run

            async def item_result(item: BatchItem):
                try:
                    async with self.slots:
                        with track_pi_calls() as timings:
                            result = await evaluate(item.state)
                        outcome = {"result": {**result, "pi_elapsed_ms": sum(timings)}}
                except ServiceError as error:
                    logger.warning("Batch item failed: status=%s code=%s", error.status, error.code)
                    outcome = {"error": error.message, "status": error.status, "code": error.code}
                saved = self.results(execution_id)
                saved[str(item.id)] = outcome
                self.db.execute(
                    "UPDATE executions SET results=? WHERE id=?",
                    (json.dumps(saved), execution_id),
                )
                self.db.commit()
                run.changed.set()

            async def work():
                jobs = [asyncio.create_task(item_result(item)) for item in payload.items]
                try:
                    await asyncio.wait_for(asyncio.gather(*jobs), timeout=240)
                finally:
                    for job in jobs:
                        job.cancel()
                    await asyncio.gather(*jobs, return_exceptions=True)
                    run.changed.set()

            run.task = asyncio.create_task(work())

            def finished(task: asyncio.Task[None]):
                if not task.cancelled() and task.exception() is not None:
                    logger.error("Local batch interrupted: %s", type(task.exception()).__name__)
                self.runs.pop(execution_id, None)

            run.task.add_done_callback(finished)

        async def events():
            sent: set[str] = set()
            while True:
                active = self.runs.get(execution_id)
                if active:
                    active.changed.clear()
                for item_id, outcome in self.results(execution_id).items():
                    if item_id not in sent:
                        sent.add(item_id)
                        yield json.dumps({"type": "result", "id": item_id, **outcome}) + "\n"
                if len(sent) == len(payload.items):
                    yield json.dumps({"type": "done"}) + "\n"
                    return
                if active is None or active.task is None or active.task.done():
                    yield (
                        json.dumps(
                            {
                                "type": "error",
                                "detail": (
                                    "This execution was interrupted. Completed items were saved; "
                                    "the same execution ID will not dispatch again. Review usage "
                                    "before deliberately starting a new batch."
                                ),
                            }
                        )
                        + "\n"
                    )
                    return
                await active.changed.wait()

        return StreamingResponse(
            events(),
            media_type="application/x-ndjson",
            headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
        )


async def execute_batch(
    payload: BatchRequest,
    request: Request,
    profile_id: str,
    evaluate: Callable[[dict[str, Any]], Awaitable[dict[str, Any]]],
) -> StreamingResponse:
    return request.app.state.decision_batches.stream(payload, profile_id, evaluate)
