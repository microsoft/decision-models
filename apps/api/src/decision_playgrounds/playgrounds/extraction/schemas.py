import base64
import warnings
from datetime import UTC, date, datetime, time
from io import BytesIO
from typing import Annotated, Literal

from PIL import Image
from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    JsonValue,
    StrictBool,
    StrictFloat,
    StrictInt,
    TypeAdapter,
    model_validator,
)

from decision_playgrounds.core.images import MAX_SOURCE_PIXELS, validate_image

FieldType = Literal["text", "number", "duration", "date", "time", "datetime", "list"]
DurationUnit = Literal["seconds", "minutes", "hours", "days", "weeks", "months", "years"]
DecimalPlaces = Annotated[StrictInt, Field(ge=0, le=6)]
Probability = Annotated[StrictFloat, Field(ge=0, le=1, allow_inf_nan=False)]


class FieldBase(BaseModel):
    model_config = ConfigDict(extra="forbid")
    instructions: str | None = Field(default=None, max_length=8000)
    null_threshold: Probability = 0.5


class TextField(FieldBase):
    type: Literal["text"]


class NumberField(FieldBase):
    type: Literal["number"]
    decimals: DecimalPlaces | None = None
    integer: StrictBool | None = None
    unit: str | None = Field(default=None, min_length=1, max_length=80)


class DurationField(FieldBase):
    type: Literal["duration"]
    unit: DurationUnit = "seconds"
    decimals: DecimalPlaces | None = None
    integer: StrictBool | None = None


class TemporalField(FieldBase):
    type: Literal["date", "time", "datetime"]


class ListField(FieldBase):
    type: Literal["list"]
    items: Literal["text", "number", "date"]
    decimals: DecimalPlaces | None = None

    @model_validator(mode="after")
    def numeric_options(self) -> "ListField":
        if self.decimals is not None and self.items != "number":
            raise ValueError("List decimals are supported only for number items.")
        return self


ExtractionField = Annotated[
    TextField | NumberField | DurationField | TemporalField | ListField, Field(discriminator="type")
]
FieldName = Annotated[str, Field(strict=True, pattern=r"^[A-Za-z_][A-Za-z0-9_.-]{0,63}$")]


def validate_extraction_image(value: str) -> str:
    validate_image(value, max_bytes=8 * 1024 * 1024)
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(BytesIO(base64.b64decode(value.split(",", 1)[1]))) as image:
                if image.format not in {"PNG", "JPEG", "WEBP"}:
                    raise ValueError("Image content must be PNG, JPEG, or WebP.")
                if image.width * image.height > MAX_SOURCE_PIXELS:
                    raise ValueError("Images must not exceed 25 megapixels.")
                image.verify()
    except (OSError, Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
        raise ValueError("Image could not be decoded safely.") from exc
    return value


ExtractionImage = Annotated[
    str, Field(max_length=11_185_000), AfterValidator(validate_extraction_image)
]


class ExtractionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    state: str = Field(default="", max_length=100_000)
    images: list[ExtractionImage] = Field(default_factory=list, max_length=4)
    reference_date: date = Field(default_factory=lambda: datetime.now(UTC).date())
    fields: dict[FieldName, ExtractionField] = Field(min_length=1, max_length=64)

    @model_validator(mode="after")
    def evidence(self) -> "ExtractionRequest":
        if not self.state.strip() and not self.images:
            raise ValueError("Provide text or at least one image.")
        if set(self.fields) & {"constructor", "prototype", "__proto__"}:
            raise ValueError("Reserved field name.")
        return self


Span = Annotated[list[Annotated[StrictInt, Field(ge=0)]], Field(min_length=2, max_length=2)]


class ExtractionAnswer(BaseModel):
    model_config = ConfigDict(extra="allow")
    type: FieldType
    value: JsonValue
    guess: JsonValue = None
    p_null: Probability
    confidence: Probability
    source: str | None = None
    span: Span | None = None
    spans: list[Span] | None = None
    confidences: list[Probability] | None = None
    unit: str | None = None


class ExtractionResponse(BaseModel):
    model: str = Field(min_length=1)
    answers: dict[str, ExtractionAnswer]
    truncated: StrictBool
    usage: dict[str, JsonValue]
    latency_ms: StrictFloat = Field(ge=0, allow_inf_nan=False)
    round_trip_ms: StrictFloat = Field(ge=0, allow_inf_nan=False)


NUMBER = TypeAdapter(StrictInt | StrictFloat)


def validate_value(value: JsonValue, kind: str) -> None:
    if kind in {"number", "duration"}:
        number = NUMBER.validate_python(value)
        if not float("-inf") < number < float("inf"):
            raise ValueError("Non-finite number.")
    elif not isinstance(value, str):
        raise ValueError("Expected a string value.")
    elif kind == "date":
        if date.fromisoformat(value).isoformat() != value:
            raise ValueError("Expected an ISO date.")
    elif kind == "time":
        time.fromisoformat(value)
    elif kind == "datetime":
        datetime.fromisoformat(value)


def validate_answers(response: ExtractionResponse, request: ExtractionRequest) -> None:
    if set(response.answers) != set(request.fields):
        raise ValueError("Missing or unexpected fields.")
    for name, field in request.fields.items():
        answer = response.answers[name]
        if answer.type != field.type:
            raise ValueError("Answer type does not match field type.")
        if field.type == "list":
            if not isinstance(answer.value, list):
                raise ValueError("List values must be arrays, never null.")
            for item in answer.value:
                validate_value(item, field.items)
            if answer.p_null >= field.null_threshold and answer.value:
                raise ValueError("Null threshold was not applied to the list.")
            if answer.spans is not None and len(answer.spans) != len(answer.value):
                raise ValueError("List spans must match item count.")
            if answer.confidences is not None and len(answer.confidences) != len(answer.value):
                raise ValueError("List confidences must match item count.")
        elif answer.value is not None:
            validate_value(answer.value, field.type)
            if answer.p_null >= field.null_threshold:
                raise ValueError("Null threshold was not applied.")
        if answer.guess is not None:
            if field.type == "list":
                if not isinstance(answer.guess, list):
                    raise ValueError("List guess must be an array.")
                for item in answer.guess:
                    validate_value(item, field.items)
            else:
                validate_value(answer.guess, field.type)
        if field.type == "text":
            if answer.source not in {"state", "none"} and answer.source not in {
                f"image:{index + 1}" for index in range(len(request.images))
            }:
                raise ValueError("Invalid text source.")
            if answer.source and answer.source.startswith("image:") and answer.value is not None:
                raise ValueError("Image text must be returned as a guess, not a state span.")
            if answer.value is not None and (
                answer.source != "state"
                or answer.span is None
                or request.state[answer.span[0] : answer.span[1]] != answer.value
            ):
                raise ValueError("Text answer does not match its source span.")
        for span in ([answer.span] if answer.span is not None else []) + (answer.spans or []):
            if not 0 <= span[0] < span[1] <= len(request.state):
                raise ValueError("Source span is out of bounds.")
