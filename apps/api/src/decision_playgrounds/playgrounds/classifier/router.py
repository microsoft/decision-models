from fastapi import APIRouter, Request

from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.core.foundry import ChoiceAnswer, Foundry, validate_distribution
from decision_playgrounds.playgrounds.classifier.questions import DEFAULT_QUESTIONS
from decision_playgrounds.playgrounds.classifier.schemas import (
    Classification,
    ClassifyRequest,
    ClassifyResponse,
    DimensionResult,
    PromptSet,
)

router = APIRouter(prefix="/classifier", tags=["classifier"])


@router.get("/prompts", response_model=PromptSet)
def prompts() -> PromptSet:
    return PromptSet.model_validate(DEFAULT_QUESTIONS)


def parse_choice(answer: dict, choices: set[str], dimension: str) -> DimensionResult:
    try:
        parsed = ChoiceAnswer.model_validate(answer)
    except ValueError as exc:
        raise ServiceError(502, f"System One returned an invalid {dimension} answer.") from exc
    validate_distribution(parsed.probabilities, choices)
    if parsed.choice not in choices:
        raise ServiceError(502, f"System One selected an unsupported {dimension} label.")
    return DimensionResult(
        label=parsed.choice,
        confidence=max(parsed.probabilities.values()),
        probabilities=parsed.probabilities,
    )


@router.post("/classify", response_model=ClassifyResponse)
async def classify(payload: ClassifyRequest, request: Request) -> ClassifyResponse:
    system_one: Foundry = request.app.state.system_one
    questions = payload.prompts.model_dump()

    async def classify_one(index: int, query: str) -> tuple[Classification, dict]:
        answers, usage = await system_one.ask(
            payload.provider,
            query,
            questions,
        )
        requirement = parse_choice(
            answers["requirement"], set(payload.prompts.requirement.criteria), "requirement"
        )
        breadth = parse_choice(answers["breadth"], set(payload.prompts.breadth.criteria), "breadth")
        return (
            Classification(
                index=index,
                requirement=requirement,
                breadth=breadth,
            ),
            usage,
        )

    completed = []
    for index, query in enumerate(payload.queries):
        completed.append(await classify_one(index, query))
    return ClassifyResponse(
        provider=payload.provider,
        results=[result for result, _ in completed],
        usage=[usage for _, usage in completed],
    )
