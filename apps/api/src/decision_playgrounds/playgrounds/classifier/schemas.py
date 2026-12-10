from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from decision_playgrounds.playgrounds.classifier.questions import (
    BREADTH_CRITERIA,
    REQUIREMENT_CRITERIA,
)

RequirementLabel = Literal[
    "editFileInPlace",
    "verifyAndFix",
    "extendedExecution",
    "recurringOrTriggered",
    "exhaustiveSweep",
    "multiDeliverable",
    "signedInBrowser",
    "authorSkill",
    "none",
]


class ChoiceQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal["choice"] = "choice"
    instructions: str = Field(min_length=20, max_length=8000)
    criteria: dict[str, str]


class PromptSet(BaseModel):
    model_config = ConfigDict(extra="forbid")

    requirement: ChoiceQuestion
    breadth: ChoiceQuestion

    @field_validator("requirement")
    @classmethod
    def requirement_options(cls, value: ChoiceQuestion) -> ChoiceQuestion:
        if set(value.criteria) != set(REQUIREMENT_CRITERIA):
            raise ValueError("Requirement criteria must contain every supported label exactly once")
        return value

    @field_validator("breadth")
    @classmethod
    def breadth_options(cls, value: ChoiceQuestion) -> ChoiceQuestion:
        if set(value.criteria) != set(BREADTH_CRITERIA):
            raise ValueError("Breadth criteria must contain every integer from 0 through 10")
        return value


class ClassifyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    provider: Literal["pi"] = "pi"
    queries: list[str] = Field(min_length=1, max_length=24)
    prompts: PromptSet

    @field_validator("queries")
    @classmethod
    def clean_queries(cls, values: list[str]) -> list[str]:
        cleaned = [value.strip() for value in values]
        if any(not value or len(value) > 4000 for value in cleaned):
            raise ValueError("Queries must contain between 1 and 4000 characters")
        return cleaned


class DimensionResult(BaseModel):
    label: str
    confidence: float
    probabilities: dict[str, float]


class Classification(BaseModel):
    index: int
    requirement: DimensionResult
    breadth: DimensionResult


class ClassifyResponse(BaseModel):
    provider: Literal["pi"]
    results: list[Classification]
    usage: list[dict]
