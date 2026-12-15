from pydantic import BaseModel

from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.core.foundry import ChoiceAnswer, validate_distribution


class DimensionResult(BaseModel):
    label: str
    confidence: float
    probabilities: dict[str, float]


def parse_choice(answer: dict, choices: set[str], dimension: str) -> DimensionResult:
    try:
        parsed = ChoiceAnswer.model_validate(answer)
    except ValueError as exc:
        raise ServiceError(502, f"System One returned an invalid {dimension} answer.") from exc
    validate_distribution(parsed.probabilities, choices)
    if parsed.choice not in choices:
        raise ServiceError(502, f"System One selected an unsupported {dimension} label.")
    confidence = parsed.probabilities[parsed.choice]
    if confidence < max(parsed.probabilities.values()):
        raise ServiceError(502, f"System One selected a non-highest-probability {dimension} label.")
    return DimensionResult(
        label=parsed.choice,
        confidence=confidence,
        probabilities=parsed.probabilities,
    )
