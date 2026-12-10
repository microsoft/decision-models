from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from decision_playgrounds.core.images import ImageDataUrl
from decision_playgrounds.core.spec import Questions


class ClassificationOption(BaseModel):
    model_config = ConfigDict(extra="forbid")

    label: str = Field(min_length=1, max_length=40, pattern=r"^[a-z0-9][a-z0-9-]*$")
    description: str = Field(min_length=1, max_length=300)

    @field_validator("description")
    @classmethod
    def nonempty_description(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Option descriptions cannot be blank")
        return value.strip()


class ClassificationCriterion(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=40, pattern=r"^[a-z0-9][a-z0-9-]*$")
    name: str = Field(min_length=1, max_length=60)
    instructions: str = Field(min_length=1, max_length=300)
    options: list[ClassificationOption] = Field(min_length=2, max_length=12)

    @field_validator("name", "instructions")
    @classmethod
    def nonempty_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Criterion names and instructions cannot be blank")
        return value.strip()

    @model_validator(mode="after")
    def unique_option_labels(self) -> "ClassificationCriterion":
        labels = [item.label for item in self.options]
        if len(labels) != len(set(labels)):
            raise ValueError("Option labels must be unique within a criterion")
        return self


class ImageClassifyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    image: ImageDataUrl
    task: Literal["fashion", "slide-quality"] = "fashion"
    criteria: list[ClassificationCriterion] | None = Field(default=None, min_length=1, max_length=8)
    questions: Questions | None = None

    @model_validator(mode="after")
    def unique_criterion_ids(self) -> "ImageClassifyRequest":
        if self.criteria is not None and self.questions is not None:
            raise ValueError("Provide either criteria or questions")
        if self.criteria:
            ids = [item.id for item in self.criteria]
            if len(ids) != len(set(ids)):
                raise ValueError("Criterion IDs must be unique")
        return self


class ImageClassification(BaseModel):
    id: str
    name: str
    type: Literal["noul", "score"] | None = None
    label: str | None = None
    value: float | None = None
    max: int | None = None
    confidence: float | None = None
    probabilities: dict[str, float] | None = None


class ImageClassifyResponse(BaseModel):
    model: Literal["pi"] = "pi"
    results: list[ImageClassification]
    usage: dict
