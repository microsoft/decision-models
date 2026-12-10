import json
from typing import Any

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, field_validator

from decision_playgrounds.core.config import ProviderName
from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.core.foundry import Foundry
from decision_playgrounds.core.spec import Questions, parse_numeric_answer, question_dict
from decision_playgrounds.playgrounds.classifier.router import parse_choice
from decision_playgrounds.playgrounds.decision_labs.batch import BatchRequest, execute_batch
from decision_playgrounds.playgrounds.decision_labs.profiles import PROFILES

router = APIRouter(tags=["decision-labs"])


class EvaluateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    provider: ProviderName
    state: dict[str, Any]
    questions: Questions | None = None

    @field_validator("state")
    @classmethod
    def bounded_state(cls, value: dict[str, Any]) -> dict[str, Any]:
        if len(json.dumps(value)) > 32_000:
            raise ValueError("State must not exceed 32,000 characters")
        return value


class EvaluateResponse(BaseModel):
    provider: ProviderName
    answers: dict[str, dict[str, Any]]
    decision: dict[str, Any]
    usage: dict[str, Any]


class PolicyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    state: dict[str, Any]
    questions: Questions
    answers: dict[str, dict[str, Any]]


class PolicyResponse(BaseModel):
    answers: dict[str, dict[str, Any]]
    decision: dict[str, Any]


def profile_payload(profile_id: str) -> dict[str, Any]:
    profile = PROFILES[profile_id]
    return {
        "id": profile.id,
        "title": profile.title,
        "description": profile.description,
        "corpus_title": profile.corpus_title,
        "source_url": profile.source_url,
        "questions": question_dict(profile.questions),
        "examples": profile.examples,
    }


def validate_questions(profile_id: str, questions: Questions) -> None:
    defaults = PROFILES[profile_id].questions
    if set(questions) != set(defaults):
        raise ValueError("Question IDs must match the demo specification")
    for key, question in questions.items():
        default = defaults[key]
        if question.type != default.type:
            raise ValueError(f"{key} must remain a {default.type} question")
        if question.type == "choice" and set(question.criteria) != set(default.criteria):
            raise ValueError(f"{key} option labels are bound by the application")
        if question.type == "score" and len(question.criteria) != len(default.criteria):
            raise ValueError(f"{key} score levels are bound by the application")


def parse_answers(
    profile_id: str, questions: Questions, raw_answers: dict[str, Any]
) -> dict[str, dict[str, Any]]:
    parsed: dict[str, dict[str, Any]] = {}
    for key, question in questions.items():
        raw = raw_answers[key]
        if question.type == "choice":
            result = parse_choice(raw, set(question.criteria), key)
            parsed[key] = {
                "type": "choice",
                "value": result.label,
                "confidence": result.confidence,
                "probabilities": result.probabilities,
            }
        else:
            numeric = parse_numeric_answer(raw, question.model_dump(), key)
            parsed[key] = numeric
    return parsed


def make_profile_router(profile_id: str) -> APIRouter:
    profile = PROFILES[profile_id]
    profile_router = APIRouter(prefix=f"/{profile_id}", tags=[profile_id])

    @profile_router.get("/profile")
    async def get_profile() -> dict[str, Any]:
        return profile_payload(profile_id)

    @profile_router.post("/evaluate", response_model=EvaluateResponse)
    async def evaluate(payload: EvaluateRequest, request: Request) -> EvaluateResponse:
        system_one: Foundry = request.app.state.system_one
        questions = payload.questions or profile.questions
        try:
            validate_questions(profile_id, questions)
        except ValueError as exc:
            raise ServiceError(422, str(exc)) from exc
        answers, usage = await system_one.ask(
            payload.provider, payload.state, question_dict(questions)
        )
        parsed = parse_answers(profile_id, questions, answers)
        return EvaluateResponse(
            provider=payload.provider,
            answers=parsed,
            decision=profile.policy(payload.state, parsed),
            usage=usage,
        )

    @profile_router.post("/policy", response_model=PolicyResponse, include_in_schema=False)
    async def apply_policy(payload: PolicyRequest) -> PolicyResponse:
        try:
            validate_questions(profile_id, payload.questions)
        except ValueError as exc:
            raise ServiceError(422, str(exc)) from exc
        if set(payload.answers) != set(payload.questions):
            raise ServiceError(422, "Answers must cover every configured question exactly once.")
        parsed = parse_answers(profile_id, payload.questions, payload.answers)
        return PolicyResponse(answers=parsed, decision=profile.policy(payload.state, parsed))

    @profile_router.post("/batch")
    async def batch(payload: BatchRequest, request: Request):
        questions = payload.questions or profile.questions
        try:
            validate_questions(profile_id, questions)
        except ValueError as error:
            raise ServiceError(422, str(error)) from error

        async def evaluate_item(state: dict[str, Any]):
            result = await evaluate(
                EvaluateRequest(provider="pi", state=state, questions=questions), request
            )
            return result.model_dump()

        return await execute_batch(payload, request, profile_id, evaluate_item)

    return profile_router


for profile_key in PROFILES:
    router.include_router(make_profile_router(profile_key))
