import asyncio
from uuid import UUID

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, Field

from decision_playgrounds.playgrounds.sql_search.corpus import (
    CORPUS_HASH,
    CORPUS_VERSION,
    EXAMPLES,
    PRODUCTS,
    TICKETS,
)
from decision_playgrounds.playgrounds.sql_search.questions import SQLQuestions
from decision_playgrounds.playgrounds.sql_search.service import SQLSearch

router = APIRouter(prefix="/sql-search", tags=["sql-search"])


def user_id(request: Request) -> str:
    return "local"


class QueryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    execution_id: UUID
    sql: str = Field(min_length=1, max_length=16_384)
    questions: SQLQuestions = Field(default_factory=SQLQuestions.defaults)


class CancelRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    execution_id: UUID


@router.get("/corpus")
def corpus(request: Request) -> dict:
    service: SQLSearch = request.app.state.sql_search
    return {
        "version": CORPUS_VERSION,
        "hash": CORPUS_HASH,
        "synthetic": True,
        "tables": [
            {
                "name": "tickets",
                "columns": {
                    "id": "INTEGER",
                    "subject": "VARCHAR",
                    "body": "VARCHAR",
                    "product": "VARCHAR",
                    "status": "VARCHAR",
                    "created_at": "DATE",
                },
                "rows": TICKETS,
            },
            {
                "name": "products",
                "columns": {"name": "VARCHAR", "team": "VARCHAR"},
                "rows": PRODUCTS,
            },
        ],
        "examples": EXAMPLES,
        "model": {
            "configured": service.system_one.settings.configured,
            "provider": "pi",
            "name": service.system_one.settings.foundry_deployment,
        },
        "questions": SQLQuestions.defaults().model_dump(),
        "limits": {"result_rows": 100, "evaluation_pairs": 500, "timeout_seconds": 60},
    }


@router.post("/query")
async def query(payload: QueryRequest, request: Request) -> dict:
    service: SQLSearch = request.app.state.sql_search
    user = user_id(request)
    task = asyncio.create_task(
        service.execute(payload.execution_id, payload.sql, user, payload.questions)
    )
    try:
        while not task.done():
            await asyncio.wait({task}, timeout=0.1)
            if not task.done() and await request.is_disconnected():
                service.cancel(payload.execution_id, user)
        return await task
    finally:
        if not task.done():
            task.cancel()
        await asyncio.gather(task, return_exceptions=True)


@router.post("/cancel")
async def cancel(payload: CancelRequest, request: Request) -> dict:
    request.app.state.sql_search.cancel(payload.execution_id, user_id(request))
    return {"cancelled": True}
