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
from playgrounds.holiday.leftover_remix.questions import leftover_questions

router = APIRouter()


class FridgeItem(Strict):
    id: ItemId
    name: Name


class Dish(Strict):
    id: ItemId
    name: Name
    needs: Text = ""


class LeftoverRequest(Strict):
    items: list[FridgeItem] = Field(min_length=1, max_length=14)
    dishes: list[Dish] = Field(min_length=1, max_length=8)


@router.post("/leftovers")
async def leftovers(payload: LeftoverRequest, request: Request) -> dict[str, Any]:
    """For each fridge item, ask whether it can be used in each dish (one call per item)."""
    unique([item.id for item in payload.items], "Fridge item")
    unique([dish.id for dish in payload.dishes], "Dish")
    questions = validated(leftover_questions([dish.model_dump() for dish in payload.dishes]))
    answers = await ask_all(
        request, [({"fridge_item": item.name}, questions, None) for item in payload.items]
    )
    return {
        "answers": {
            item.id: {
                dish.id: answer[f"d{index}"]["value"] for index, dish in enumerate(payload.dishes)
            }
            for item, answer in zip(payload.items, answers, strict=True)
        },
        "calls": len(answers),
    }
