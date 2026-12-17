"""Shared helpers for the Holiday Playground demos.

Each demo asks Microsoft-Decision-1 small typed questions about many items. The
routes return only MD1 answers; plans are built in application code on the client.
"""

import asyncio
from typing import Annotated, Any

from fastapi import Request
from pydantic import BaseModel, ConfigDict, StringConstraints, TypeAdapter

from decision_playgrounds.core.answers import parse_choice
from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.core.foundry import Foundry
from decision_playgrounds.core.spec import Questions, parse_numeric_answer

ItemId = Annotated[str, StringConstraints(pattern=r"^[a-z0-9][a-z0-9-]{0,39}$")]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Text = Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)]
CONCURRENCY = 6


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


def unique(ids: list[str], label: str) -> None:
    if len(set(ids)) != len(ids):
        raise ServiceError(422, f"{label} IDs must be unique.")


def validated(questions: dict[str, Any]) -> dict[str, Any]:
    TypeAdapter(Questions).validate_python(questions)
    return questions


def parse(question: dict[str, Any], raw: dict[str, Any], label: str) -> dict[str, Any]:
    if question["type"] == "choice":
        result = parse_choice(raw, set(question["criteria"]), label)
        return {"type": "choice", "value": result.label, "probabilities": result.probabilities}
    return parse_numeric_answer(raw, question, label)


async def ask_all(
    request: Request,
    calls: list[tuple[Any, dict[str, Any], list[str] | None]],
) -> list[dict[str, dict[str, Any]]]:
    """Run independent System One calls with bounded concurrency, preserving order."""
    system_one: Foundry = request.app.state.system_one
    slots = asyncio.Semaphore(CONCURRENCY)

    async def one(state: Any, questions: dict[str, Any], images: list[str] | None):
        async with slots:
            if images:
                answers, _ = await system_one.ask_multimodal(state, images, questions)
            else:
                answers, _ = await system_one.ask("pi", state, questions)
        return {key: parse(q, answers[key], key) for key, q in questions.items()}

    return list(await asyncio.gather(*(one(*call) for call in calls)))
