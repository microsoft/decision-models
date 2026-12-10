from typing import Annotated, Any, Literal

from pydantic import Field, model_validator

from decision_playgrounds.core.images import ImageDataUrl
from decision_playgrounds.core.spec import Questions, StrictSpecModel

Nonnegative = Annotated[float, Field(ge=0, allow_inf_nan=False)]
Probability = Annotated[float, Field(ge=0, le=1, allow_inf_nan=False)]
Split = Literal["development", "holdout"]


class Nutrients(StrictSpecModel):
    calories: Nonnegative
    protein_g: Nonnegative
    carbs_g: Nonnegative
    fat_g: Nonnegative


class CatalogIngredient(StrictSpecModel):
    id: str
    name: str
    per_gram: Nutrients


class ReferenceIngredient(StrictSpecModel):
    id: str
    name: str
    grams: Nonnegative
    nutrients: Nutrients


class Reference(StrictSpecModel):
    grams: Nonnegative
    nutrients: Nutrients
    ingredients: list[ReferenceIngredient]


class Sample(StrictSpecModel):
    id: str
    name: str
    dish_id: str
    split: Split
    source_group: str
    image_url: str
    image_sha256: str
    label_sha256: str
    reference: Reference


class Source(StrictSpecModel):
    name: str
    url: str
    license: str
    license_url: str
    attribution: str
    description: str
    metadata_sha256: dict[str, str]


class Benchmarks(StrictSpecModel):
    version: str
    source: Source
    catalog: list[CatalogIngredient]
    samples: list[Sample]


class Policy(StrictSpecModel):
    presence_threshold: float = Field(default=0.7, ge=0.55, le=0.95, allow_inf_nan=False)
    portion_threshold: float = Field(default=0.6, ge=0.5, le=0.95, allow_inf_nan=False)


class SampleRequest(StrictSpecModel):
    sample_id: str = Field(pattern=r"^plate-0[1-6]$")


class PhotoRequest(StrictSpecModel):
    sample_id: str | None = Field(default=None, pattern=r"^plate-0[1-6]$")
    image: ImageDataUrl | None = None

    @model_validator(mode="after")
    def one_image_source(self) -> "PhotoRequest":
        if (self.sample_id is None) == (self.image is None):
            raise ValueError("Provide exactly one of sample_id or image")
        return self


class PredictRequest(PhotoRequest):
    policy: Policy = Field(default_factory=Policy)


class ProfilePolicy(StrictSpecModel):
    classification_threshold: float = Field(default=0.6, ge=0.5, le=0.95, allow_inf_nan=False)


class ClassifyRequest(PhotoRequest):
    policy: ProfilePolicy = Field(default_factory=ProfilePolicy)
    questions: Questions | None = None


class Classification(StrictSpecModel):
    label: str
    selected_label: str
    selected_probability: Probability
    probabilities: dict[str, Probability]
    reason: (
        Literal[
            "low_probability",
            "model_unclear",
            "content_unclear",
            "not_food",
            "conflicting_judgments",
        ]
        | None
    ) = None


class MealAssessments(StrictSpecModel):
    content: Classification
    portion: Classification
    protein: Classification
    carbs: Classification
    fat: Classification
    vegetarian: Classification
    vegan: Classification
    keto_style: Classification


class Quantity(StrictSpecModel):
    low: Nonnegative
    estimate: Nonnegative
    high: Nonnegative


class NutritionEstimate(StrictSpecModel):
    low: Nutrients
    estimate: Nutrients
    high: Nutrients


class IngredientPrediction(StrictSpecModel):
    id: str
    name: str
    presence_probability: Probability
    presence: Literal["present", "uncertain", "absent"]
    portion_label: str | None = None
    portion_probability: Probability | None = None
    portion_probabilities: dict[str, Probability] | None = None
    grams: Quantity | None = None
    nutrients: NutritionEstimate | None = None


class CallTrace(StrictSpecModel):
    phase: Literal["presence", "portions", "profile"]
    state: dict[str, Any]
    questions: dict[str, Any]
    answers: dict[str, Any]
    usage: dict[str, Any]
    elapsed_ms: Nonnegative


class Evaluation(StrictSpecModel):
    reference: Reference
    true_positives: int
    false_positives: int
    false_negatives: int
    ingredient_precision: Probability | None
    ingredient_recall: Probability
    portion_mae_g: Nonnegative | None
    portion_scored: int
    portion_expected: int
    macro_absolute_error: Nutrients | None
    macro_range_contains_reference: dict[str, bool] | None


class Prediction(StrictSpecModel):
    version: str
    benchmark_version: str
    model: str
    endpoint_host: str | None
    image_sha256: str
    policy: Policy
    status: Literal["estimated", "partial", "abstained"]
    ingredients: list[IngredientPrediction]
    unmapped_probability: Probability
    totals: NutritionEstimate | None
    issues: list[str]
    calls: list[CallTrace]
    input_tokens: int | None
    output_tokens: int | None
    elapsed_ms: Nonnegative
    evaluation: Evaluation | None


class MealPrediction(StrictSpecModel):
    version: str
    model: str
    endpoint_host: str | None
    image_sha256: str
    policy: ProfilePolicy
    status: Literal["profiled", "partial", "abstained", "not_food"]
    assessments: MealAssessments
    warnings: list[str]
    calls: list[CallTrace]
    input_tokens: int | None
    output_tokens: int | None
    elapsed_ms: Nonnegative
