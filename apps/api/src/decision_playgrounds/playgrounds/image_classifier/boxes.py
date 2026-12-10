import re
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, Field, model_validator

from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.core.images import ImageDataUrl

router = APIRouter()


class BoxQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid")
    type: Literal["box"]
    instructions: str = Field(min_length=1, max_length=8000)

    @model_validator(mode="after")
    def validate_references(self) -> "BoxQuestion":
        references = re.findall(r"`[^`]*`", self.instructions)
        if (
            not 1 <= len(references) <= 4
            or any(reference != "`photo`" for reference in references)
            or "`" in self.instructions.replace("`photo`", "")
        ):
            raise ValueError(
                "Name `photo` one to four times; no other image references are allowed."
            )
        return self


QuestionId = Annotated[str, Field(pattern=r"^[a-z0-9][a-z0-9_-]{0,39}$")]


class BoxRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    image: ImageDataUrl
    questions: dict[QuestionId, BoxQuestion] = Field(min_length=1, max_length=4)

    @model_validator(mode="after")
    def validate_ids(self) -> "BoxRequest":
        if set(self.questions) & {"constructor", "prototype", "__proto__"}:
            raise ValueError("Reserved question ID.")
        return self


class Box(BaseModel):
    top: float = Field(ge=0, le=1, allow_inf_nan=False)
    bottom: float = Field(ge=0, le=1, allow_inf_nan=False)
    left: float = Field(ge=0, le=1, allow_inf_nan=False)
    right: float = Field(ge=0, le=1, allow_inf_nan=False)

    @model_validator(mode="after")
    def validate_edges(self) -> "Box":
        if self.top >= self.bottom or self.left >= self.right:
            raise ValueError("Box edges must enclose a positive area.")
        return self


class BoxAnswer(BaseModel):
    type: Literal["box"]
    box: Box
    confidence: float = Field(ge=0, le=1, allow_inf_nan=False)


class BoxResult(BoxAnswer):
    id: str
    target: str


class BoxResponse(BaseModel):
    model: str = Field(min_length=1)
    results: list[BoxResult]
    usage: dict[str, Any]
    latency_ms: float


@router.post("/image-classifier/boxes", response_model=BoxResponse)
async def locate(payload: BoxRequest, request: Request) -> BoxResponse:
    raise ServiceError(
        501,
        "Bounding boxes require a private preview API that is not available through "
        "the public Foundry System One deployment. Use the classification or Food "
        "Profiler tabs with a multimodal-capable deployment instead.",
        code="preview_unavailable",
    )
