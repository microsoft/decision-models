from typing import Annotated, Any

from fastapi import APIRouter, Request
from pydantic import Field, StringConstraints

from decision_playgrounds.core.images import ImageDataUrl
from playgrounds.holiday.backend.common import ItemId, Name, Strict, ask_all, unique
from playgrounds.holiday.carry_on.questions import CARRY_ON_QUESTIONS

router = APIRouter()


class Trip(Strict):
    purpose: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=300)]
    nights: int = Field(ge=1, le=14)


class Garment(Strict):
    id: ItemId
    name: Name
    image: ImageDataUrl


class CarryOnRequest(Strict):
    trip: Trip
    garments: list[Garment] = Field(min_length=1, max_length=18)


@router.post("/carry-on")
async def carry_on(payload: CarryOnRequest, request: Request) -> dict[str, Any]:
    """Ask about each garment photo; the garment's name is never sent to MD1."""
    unique([garment.id for garment in payload.garments], "Garment")
    trip = {"trip_purpose": payload.trip.purpose, "nights": payload.trip.nights}
    answers = await ask_all(
        request,
        [(trip, CARRY_ON_QUESTIONS, [garment.image]) for garment in payload.garments],
    )
    return {
        "answers": {
            garment.id: {
                "packable": answer["packable"]["value"],
                "usefulness": answer["usefulness"]["value"],
                "slot": answer["slot"]["value"],
            }
            for garment, answer in zip(payload.garments, answers, strict=True)
        },
        "calls": len(answers),
    }
