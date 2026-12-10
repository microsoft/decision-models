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
    return DimensionResult(
        label=parsed.choice,
        confidence=max(parsed.probabilities.values()),
        probabilities=parsed.probabilities,
    )
