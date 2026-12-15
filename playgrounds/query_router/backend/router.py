from fastapi import APIRouter, Request

from decision_playgrounds.core.answers import parse_choice
from decision_playgrounds.core.cancellation import run_until_disconnect
from decision_playgrounds.core.foundry import Foundry
from playgrounds.query_router.backend.questions import DEFAULT_QUESTIONS
from playgrounds.query_router.backend.schemas import (
    Classification,
    ClassifyRequest,
    ClassifyResponse,
    PromptSet,
)

router = APIRouter(prefix="/classifier", tags=["classifier"])


@router.get("/prompts", response_model=PromptSet)
def prompts() -> PromptSet:
    return PromptSet.model_validate(DEFAULT_QUESTIONS)


@router.post("/classify", response_model=ClassifyResponse)
async def classify(payload: ClassifyRequest, request: Request) -> ClassifyResponse:
    return await run_until_disconnect(
        request,
        _classify(payload, request.app.state.system_one),
        message="The query classification was cancelled.",
    )


async def _classify(payload: ClassifyRequest, system_one: Foundry) -> ClassifyResponse:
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
