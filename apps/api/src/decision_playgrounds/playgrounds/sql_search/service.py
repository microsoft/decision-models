import asyncio
import multiprocessing
import time
from dataclasses import dataclass, field
from multiprocessing.connection import Connection
from uuid import UUID

from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.core.foundry import Foundry
from decision_playgrounds.core.spec import parse_numeric_answer
from decision_playgrounds.playgrounds.sql_search.policy import validate_sql
from decision_playgrounds.playgrounds.sql_search.questions import (
    QUESTION_VERSION,
    SQLQuestions,
    question_hash,
    questions_for,
)
from decision_playgrounds.playgrounds.sql_search.worker import (
    BATCH_SIZE,
    MAX_PAIRS,
    execute_worker,
)

MAX_EXECUTIONS = 2
QUERY_TIMEOUT = 60


@dataclass
class Execution:
    user: str = "local"
    questions: SQLQuestions = field(default_factory=SQLQuestions.defaults)
    cancel: asyncio.Event = field(default_factory=asyncio.Event)
    requests: int = 0
    pairs: int = 0
    usage: list[dict[str, int]] = field(default_factory=list)


class SQLSearch:
    def __init__(self, system_one: Foundry):
        self.system_one = system_one
        self.active: dict[UUID, Execution] = {}
        self.starts: list[tuple[float, str]] = []

    def cancel(self, execution_id: UUID, user: str = "local") -> None:
        execution = self.active.get(execution_id)
        if execution is None or execution.user != user:
            raise ServiceError(404, "This SQL execution is not running.")
        execution.cancel.set()

    async def close(self) -> None:
        for execution in list(self.active.values()):
            execution.cancel.set()

    async def drive(self, pipe: Connection, process, execution: Execution) -> dict:
        while True:
            ready = await asyncio.to_thread(pipe.poll, 0.05)
            if not ready:
                if not process.is_alive():
                    raise ServiceError(500, "The SQL worker exited unexpectedly.")
                continue
            try:
                message = pipe.recv()
            except EOFError as exc:
                raise ServiceError(500, "The SQL worker closed unexpectedly.") from exc
            if message["kind"] == "result":
                return message["result"]
            if message["kind"] == "error":
                raise ServiceError(400, message["detail"])
            pairs = message["pairs"]
            if (
                not 1 <= len(pairs) <= BATCH_SIZE
                or execution.pairs + len(pairs) > MAX_PAIRS
                or execution.requests >= 25
            ):
                raise ServiceError(429, "SQL inference budget exceeded.")
            execution.pairs += len(pairs)
            execution.requests += 1
            state, questions = questions_for(pairs, execution.questions)
            answers, usage = await self.system_one.ask("pi", state, questions)
            probabilities = [
                parse_numeric_answer(answers[key], questions[key], "SQL match")["value"]
                for key in questions
            ]
            tokens = {}
            for name in ("input_tokens", "output_tokens"):
                value = usage.get(name)
                if value is not None:
                    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
                        raise ServiceError(502, "Pi returned invalid token usage.")
                    tokens[name] = value
            execution.usage.append(tokens)
            pipe.send(
                {
                    "kind": "probabilities",
                    "probabilities": probabilities,
                }
            )

    async def execute(
        self,
        execution_id: UUID,
        sql: str,
        user: str = "local",
        questions: SQLQuestions | None = None,
    ) -> dict:
        sql = validate_sql(sql)
        if execution_id in self.active:
            raise ServiceError(409, "This execution ID is already running.")
        if len(self.active) >= MAX_EXECUTIONS:
            raise ServiceError(429, "Two SQL queries are already running. Wait and retry.")
        now = time.monotonic()
        self.starts = [(started, owner) for started, owner in self.starts if now - started < 3600]
        if len(self.starts) >= 240 or sum(owner == user for _, owner in self.starts) >= 120:
            raise ServiceError(
                429, "SQL Search hourly limit reached (120 queries per user, 240 per API replica)."
            )
        self.starts.append((now, user))
        execution = Execution(user=user, questions=questions or SQLQuestions.defaults())
        self.active[execution_id] = execution
        start = time.monotonic()
        context = multiprocessing.get_context("spawn")
        parent, child = context.Pipe()
        process = context.Process(target=execute_worker, args=(child, sql), daemon=True)
        driver = cancelled = None
        try:
            process.start()
            child.close()
            driver = asyncio.create_task(self.drive(parent, process, execution))
            cancelled = asyncio.create_task(execution.cancel.wait())
            done, _ = await asyncio.wait(
                {driver, cancelled}, timeout=QUERY_TIMEOUT, return_when=asyncio.FIRST_COMPLETED
            )
            if not done:
                raise ServiceError(504, "SQL exceeded the 60-second query deadline.")
            if cancelled in done:
                raise ServiceError(409, "SQL execution cancelled.")
            result = await driver
            return {
                **result,
                "execution_id": str(execution_id),
                "elapsed_ms": round((time.monotonic() - start) * 1000),
                "requests": execution.requests,
                "usage": execution.usage,
                "provider": "pi",
                "model": self.system_one.settings.foundry_deployment,
                "question_version": QUESTION_VERSION,
                "question_hash": question_hash(
                    execution.questions, self.system_one.settings.foundry_deployment
                ),
                "questions": execution.questions.model_dump(),
            }
        except ServiceError as exc:
            if execution.requests:
                raise ServiceError(
                    exc.status,
                    f"{exc.message} {execution.requests} MD1 evaluation attempt(s); "
                    "usage is unknown for any requests sent before failure or cancellation.",
                ) from exc
            raise
        finally:
            for task in (driver, cancelled):
                if task is not None:
                    task.cancel()
            await asyncio.gather(
                *(task for task in (driver, cancelled) if task is not None),
                return_exceptions=True,
            )
            if process.pid is not None:
                if process.is_alive():
                    process.terminate()
                await asyncio.to_thread(process.join, 1)
                if process.is_alive():
                    process.kill()
                    await asyncio.to_thread(process.join)
                process.close()
            parent.close()
            child.close()
            self.active.pop(execution_id, None)
