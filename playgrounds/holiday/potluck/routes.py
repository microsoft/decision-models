from typing import Any

from fastapi import APIRouter, Request
from pydantic import Field

from playgrounds.holiday.backend.common import ItemId, Name, Strict, ask_all, unique
from playgrounds.holiday.potluck.questions import POTLUCK_QUESTIONS

router = APIRouter()


class PotluckDish(Strict):
    id: ItemId
    text: Name


class PotluckRequest(Strict):
    dishes: list[PotluckDish] = Field(min_length=1, max_length=16)


@router.post("/potluck")
async def potluck(payload: PotluckRequest, request: Request) -> dict[str, Any]:
    """Classify each dish's course and whether it is vegetarian (one call per dish)."""
    unique([dish.id for dish in payload.dishes], "Dish")
    answers = await ask_all(
        request, [(dish.text, POTLUCK_QUESTIONS, None) for dish in payload.dishes]
    )
    return {
        "answers": {
            dish.id: {
                "course": answer["course"]["value"],
                "probabilities": answer["course"]["probabilities"],
                "vegetarian": answer["vegetarian"]["value"],
            }
            for dish, answer in zip(payload.dishes, answers, strict=True)
        },
        "calls": len(answers),
    }
