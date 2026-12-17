from typing import Any

from fastapi import APIRouter, Request
from pydantic import Field

from playgrounds.holiday.backend.common import (
    ItemId,
    Name,
    Strict,
    Text,
    ask_all,
    unique,
    validated,
)
from playgrounds.holiday.cozy_night.questions import cozy_questions

router = APIRouter()


class Activity(Strict):
    id: ItemId
    name: Name
    description: Text


class Participant(Strict):
    id: ItemId
    name: Name
    likes: Text
    loved: list[Name] = Field(default_factory=list, max_length=6)
    passed: list[Name] = Field(default_factory=list, max_length=6)


class CozyRequest(Strict):
    activities: list[Activity] = Field(min_length=1, max_length=16)
    participants: list[Participant] = Field(min_length=1, max_length=6)


@router.post("/cozy")
async def cozy(payload: CozyRequest, request: Request) -> dict[str, Any]:
    """For each activity, score how much each participant would enjoy it (one call per activity)."""
    unique([activity.id for activity in payload.activities], "Activity")
    unique([person.id for person in payload.participants], "Participant")
    questions = validated(cozy_questions([person.model_dump() for person in payload.participants]))
    answers = await ask_all(
        request,
        [
            ({"activity": activity.name, "description": activity.description}, questions, None)
            for activity in payload.activities
        ],
    )
    return {
        "answers": {
            activity.id: {
                person.id: {
                    "score": answer[f"p{index}"]["value"],
                    "probabilities": answer[f"p{index}"]["probabilities"],
                }
                for index, person in enumerate(payload.participants)
            }
            for activity, answer in zip(payload.activities, answers, strict=True)
        },
        "calls": len(answers),
    }
