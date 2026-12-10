from typing import Annotated, Any, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    ValidationError,
)

from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.core.foundry import validate_distribution


def safe_identifier(value: str) -> str:
    if value in {"constructor", "prototype", "__proto__"}:
        raise ValueError("Reserved identifier")
    return value


Identifier = Annotated[
    str, StringConstraints(pattern=r"^[a-z0-9][a-z0-9_-]{0,39}$"), AfterValidator(safe_identifier)
]
OptionIdentifier = Annotated[
    str,
    StringConstraints(pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$"),
    AfterValidator(safe_identifier),
]
Description = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=8000)
]


class StrictSpecModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ChoiceQuestion(StrictSpecModel):
    type: Literal["choice"]
    instructions: Description
    criteria: dict[OptionIdentifier, Description] = Field(min_length=2, max_length=12)


class NoulCriteria(StrictSpecModel):
    true: Description
    false: Description


class NoulQuestion(StrictSpecModel):
    type: Literal["noul"]
    instructions: Description
    criteria: NoulCriteria


class ScoreQuestion(StrictSpecModel):
    type: Literal["score"]
    instructions: Description
    criteria: list[Description] = Field(min_length=2, max_length=10)


Question = Annotated[ChoiceQuestion | NoulQuestion | ScoreQuestion, Field(discriminator="type")]
Questions = Annotated[dict[Identifier, Question], Field(min_length=1, max_length=8)]


class NoulAnswer(StrictSpecModel):
    type: Literal["noul"]
    noul: float = Field(ge=0, le=1, allow_inf_nan=False, strict=True)


class ScoreAnswer(StrictSpecModel):
    type: Literal["score"]
    score: float = Field(ge=0, allow_inf_nan=False, strict=True)
    confidence: float | None = Field(default=None, ge=0, le=1, allow_inf_nan=False)
    legend: dict[str, str] | None = None
    probabilities: dict[str, float]


def question_dict(questions: dict[str, Question]) -> dict[str, Any]:
    return {key: question.model_dump() for key, question in questions.items()}


def parse_numeric_answer(raw: dict, question: dict, label: str) -> dict[str, Any]:
    try:
        if question["type"] == "noul":
            answer = NoulAnswer.model_validate(raw)
            return {"type": "noul", "value": answer.noul}
        score = ScoreAnswer.model_validate(raw)
        maximum = len(question["criteria"]) - 1
        if score.legend is not None and score.legend != {
            str(index): description for index, description in enumerate(question["criteria"])
        }:
            raise ValueError("Score legend does not match the requested levels")
        validate_distribution(score.probabilities, {str(index) for index in range(maximum + 1)})
        if score.score > maximum:
            raise ValueError("Score exceeds its final level")
        return {
            "type": "score",
            "value": score.score,
            "max": maximum,
            "confidence": score.confidence,
            "probabilities": score.probabilities,
        }
    except (ValidationError, ValueError, KeyError) as exc:
        raise ServiceError(502, f"System One returned an invalid {label} answer.") from exc
