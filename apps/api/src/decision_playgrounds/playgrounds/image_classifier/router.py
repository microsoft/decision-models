from typing import Any

from fastapi import APIRouter, Request

from decision_playgrounds.core.foundry import Foundry
from decision_playgrounds.core.spec import parse_numeric_answer, question_dict
from decision_playgrounds.playgrounds.classifier.router import parse_choice
from decision_playgrounds.playgrounds.image_classifier.boxes import router as box_router
from decision_playgrounds.playgrounds.image_classifier.questions import (
    DEFAULT_CRITERIA,
    STATES,
    questions_for,
)
from decision_playgrounds.playgrounds.image_classifier.schemas import (
    ImageClassification,
    ImageClassifyRequest,
    ImageClassifyResponse,
)
from decision_playgrounds.playgrounds.macro_predictor.router import router as food_router

router = APIRouter(tags=["image-classifier"])


@router.post(
    "/image-classifier/classify",
    response_model=ImageClassifyResponse,
    response_model_exclude_none=True,
)
async def classify(payload: ImageClassifyRequest, request: Request) -> ImageClassifyResponse:
    system_one: Foundry = request.app.state.system_one
    criteria: list[dict[str, Any]] = (
        [
            {
                "id": item.id,
                "name": item.name,
                "instructions": item.instructions,
                "options": {option.label: option.description for option in item.options},
            }
            for item in payload.criteria
        ]
        if payload.criteria
        else DEFAULT_CRITERIA[payload.task]
    )
    questions = question_dict(payload.questions) if payload.questions else questions_for(criteria)
    names = {item["id"]: item["name"] for item in criteria}
    answers, usage = await system_one.ask_multimodal(
        STATES[payload.task],
        [payload.image],
        questions,
    )
    results = []
    for key, question in questions.items():
        if question["type"] != "choice":
            results.append(
                ImageClassification(
                    id=key,
                    name=names.get(key, key.replace("-", " ").replace("_", " ")),
                    **parse_numeric_answer(answers[key], question, key),
                )
            )
            continue
        result = parse_choice(
            answers[key],
            set(question["criteria"]),
            key,
        )
        results.append(
            ImageClassification(
                id=key,
                name=names.get(key, key.replace("-", " ").replace("_", " ")),
                label=result.label,
                confidence=result.confidence,
                probabilities=result.probabilities,
            )
        )
    return ImageClassifyResponse(results=results, usage=usage)


router.include_router(food_router)
router.include_router(box_router)
