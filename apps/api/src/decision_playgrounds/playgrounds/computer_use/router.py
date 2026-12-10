import asyncio
import logging
from typing import Any, Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from decision_playgrounds.core.config import ProviderName
from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.core.foundry import Foundry, validate_distribution
from decision_playgrounds.core.spec import parse_numeric_answer, question_dict
from decision_playgrounds.playgrounds.computer_use.questions import (
    POLICY_VERSION,
    QUESTION_VERSION,
    SATISFIED_THRESHOLD,
    SELECTED_PROBABILITY_THRESHOLD,
    build_questions,
)
from decision_playgrounds.playgrounds.computer_use.schemas import (
    TARGET_ACTIONS,
    ChoiceResult,
    ComputerState,
    DecideRequest,
    DecisionResponse,
    SatisfactionResult,
)

router = APIRouter(tags=["computer-use"])
logger = logging.getLogger(__name__)


async def _ask(
    system_one: Foundry,
    provider: ProviderName,
    state: dict[str, Any],
    questions: dict[str, Any],
) -> tuple[dict[str, Any], dict[str, Any], int]:
    for attempt in range(3):
        try:
            answers, usage = await system_one.ask(provider, state, questions)
            return answers, usage, attempt
        except ServiceError as exc:
            if provider != "pi" or exc.code != "provider_transient_424":
                raise
            if attempt == 2:
                raise ServiceError(
                    exc.status,
                    f"{exc.message} Automatic retries exhausted (3 attempts).",
                    code=exc.code,
                ) from exc
            delay = 0.5 * (2**attempt)
            logger.warning(
                "Pi HTTP 424: retrying computer-use call %s/2 in %ss.", attempt + 1, delay
            )
            await asyncio.sleep(delay)
    raise AssertionError("Unreachable retry state")


async def _disconnected(request: Request) -> None:
    while (await request.receive())["type"] != "http.disconnect":
        pass


class NoulAnswer(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal["noul"]
    noul: float = Field(ge=0, le=1, allow_inf_nan=False, strict=True)


class StrictChoiceAnswer(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal["choice"]
    choice: str
    confidence: float | None = Field(default=None, ge=0, le=1, allow_inf_nan=False, strict=True)
    probabilities: dict[str, float]


def parse_choice(raw: dict, expected: set[str], label: str) -> ChoiceResult:
    try:
        answer = StrictChoiceAnswer.model_validate(raw)
        validate_distribution(answer.probabilities, expected)
        selected_probability = answer.probabilities[answer.choice]
        if answer.choice not in expected:
            raise ValueError("Unsupported choice")
        if selected_probability < max(answer.probabilities.values()):
            raise ValueError("Selected choice is not a highest-probability option")
    except (ValidationError, ValueError, KeyError) as exc:
        raise ServiceError(502, f"System One returned an invalid {label} answer.") from exc
    return ChoiceResult(
        choice=answer.choice,
        selected_probability=selected_probability,
        probabilities=answer.probabilities,
    )


def parse_satisfied(raw: dict) -> SatisfactionResult:
    try:
        answer = NoulAnswer.model_validate(raw)
    except ValidationError as exc:
        raise ServiceError(502, "System One returned an invalid satisfied answer.") from exc
    return SatisfactionResult(yes_probability=answer.noul)


@router.post("/computer/decide", response_model=DecisionResponse)
@router.post("/computer-use/decision", response_model=DecisionResponse, include_in_schema=False)
async def decide(payload: DecideRequest, request: Request) -> DecisionResponse:
    decision = asyncio.create_task(_decide(payload, request.app.state.system_one))
    disconnected = asyncio.create_task(_disconnected(request))
    try:
        done, _ = await asyncio.wait({decision, disconnected}, return_when=asyncio.FIRST_COMPLETED)
        if disconnected in done:
            await disconnected
            raise ServiceError(499, "The computer-use decision was cancelled.")
        return await decision
    finally:
        for task in (decision, disconnected):
            if not task.done():
                task.cancel()
        await asyncio.gather(decision, disconnected, return_exceptions=True)


async def _decide(payload: DecideRequest, system_one: Foundry) -> DecisionResponse:
    state = ComputerState.model_validate(
        payload.model_dump(exclude={"provider", "confidence_threshold", "questions"})
    )
    questions = build_questions(state)
    default_questions = build_questions(state)
    if payload.questions is not None:
        supplied = question_dict(payload.questions)
        for key in ("action", "target", "satisfied"):
            if key not in questions:
                continue
            questions[key]["instructions"] = supplied[key]["instructions"]
            if key == "action":
                questions[key]["criteria"] = {
                    action: supplied[key]["criteria"][action] for action in state.capability_actions
                }
            elif key == "satisfied":
                questions[key]["criteria"] = supplied[key]["criteria"]
        questions.update(
            {
                key: question
                for key, question in supplied.items()
                if key not in {"action", "target", "satisfied"}
            }
        )
    selection_questions = {key: value for key, value in questions.items() if key != "action"}
    answers, selection_usage, selection_retries = await _ask(
        system_one, payload.provider, state.model_dump(), selection_questions
    )
    satisfied = parse_satisfied(answers["satisfied"])
    target_result = None
    if "target" in questions:
        target_result = parse_choice(
            answers["target"], set(questions["target"]["criteria"]), "target"
        )
    observations = {}
    for key, question in selection_questions.items():
        if key in {"target", "satisfied"}:
            continue
        if question["type"] == "choice":
            selected = parse_choice(answers[key], set(question["criteria"]), key)
            observations[key] = {
                "type": "choice",
                "label": selected.choice,
                "probabilities": selected.probabilities,
            }
        else:
            observations[key] = parse_numeric_answer(answers[key], question, key)
    candidates = state.target_candidates
    proposed_target = None
    if target_result is not None:
        proposed_target = next(
            (element for element in candidates if element.id == target_result.choice), None
        )
    elif len(candidates) == 1:
        proposed_target = candidates[0]
    interaction_state = {
        "task": state.task,
        "page": state.page.model_dump(),
        "page_text": state.page_text,
        "legal_actions": state.capability_actions,
    }
    if questions["action"] != default_questions["action"]:
        interaction_state = state.model_dump()
    interaction_state["selected_target"] = proposed_target.model_dump() if proposed_target else None
    action_answers, action_usage, action_retries = await _ask(
        system_one, payload.provider, interaction_state, {"action": questions["action"]}
    )
    answers.update(action_answers)
    usage = {
        "calls": [selection_usage, action_usage],
        **{
            key: selection_usage[key] + action_usage[key]
            for key in ("input_tokens", "output_tokens", "cached_input_tokens")
            if isinstance(selection_usage.get(key), (int, float))
            and isinstance(action_usage.get(key), (int, float))
        },
    }
    if selection_retries + action_retries:
        usage["provider_retry_count"] = selection_retries + action_retries
        usage["retry_usage_unknown"] = True
    action = parse_choice(answers["action"], set(questions["action"]["criteria"]), "action")
    parsed_answers: dict = {"action": action, "satisfied": satisfied}

    target = None
    if target_result is not None:
        parsed_answers["target"] = target_result

    selected_action = action.choice
    effective_confidence = action.selected_probability
    if selected_action in TARGET_ACTIONS:
        candidates = state.target_candidates
        if len(candidates) == 1:
            target = candidates[0].id
        elif target_result is not None:
            target = target_result.choice
            effective_confidence = min(effective_confidence, target_result.selected_probability)

    decision: Literal["execute", "escalate", "done"] = "execute"
    reason = None
    if selected_action == "escalate":
        decision = "escalate"
        reason = "System One requested escalation."
    elif effective_confidence < max(payload.confidence_threshold, SELECTED_PROBABILITY_THRESHOLD):
        decision = "escalate"
        reason = "The selected action or target is below the confidence threshold."
    elif selected_action == "done":
        if satisfied.yes_probability >= SATISFIED_THRESHOLD:
            decision = "done"
        else:
            decision = "escalate"
            reason = "Completion is not supported by the satisfaction gate."
    elif selected_action in TARGET_ACTIONS:
        element = next((item for item in state.target_candidates if item.id == target), None)
        suitable = element is not None and (selected_action == "click" or element.editable)
        if not suitable:
            decision = "escalate"
            reason = "The selected target is not safe and capable for the selected action."
    elif selected_action == "navigate":
        decision = "escalate"
        reason = "Navigation URL generation requires bounded escalation."

    return DecisionResponse(
        provider=payload.provider,
        status=decision,
        action=selected_action,
        target_id=target,
        confidence=effective_confidence,
        rationale=reason,
        question_version=(
            f"{QUESTION_VERSION}-custom" if questions != default_questions else QUESTION_VERSION
        ),
        policy_version=POLICY_VERSION,
        answers=parsed_answers,
        probabilities=action.probabilities,
        usage=usage,
        spec_answers=observations,
    )
