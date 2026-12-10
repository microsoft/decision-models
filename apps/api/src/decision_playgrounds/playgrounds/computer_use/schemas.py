from typing import Any, Literal

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator, model_validator

from decision_playgrounds.core.config import ProviderName
from decision_playgrounds.core.spec import ChoiceQuestion, NoulQuestion, Questions

Action = Literal[
    "click",
    "type",
    "press_enter",
    "press_escape",
    "scroll_up",
    "scroll_down",
    "go_back",
    "navigate",
    "done",
    "escalate",
]
TARGET_ACTIONS = frozenset({"click", "type"})


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)


class Viewport(StrictModel):
    width: int = Field(ge=1, le=16384)
    height: int = Field(ge=1, le=16384)


class PageMetadata(StrictModel):
    url: str = Field(min_length=1, max_length=4096)
    title: str = Field(default="", max_length=1000)
    viewport: Viewport
    can_go_back: bool = Field(validation_alias=AliasChoices("can_go_back", "canGoBack"))
    can_scroll_up: bool = Field(validation_alias=AliasChoices("can_scroll_up", "canScrollUp"))
    can_scroll_down: bool = Field(validation_alias=AliasChoices("can_scroll_down", "canScrollDown"))


class ActionableElement(StrictModel):
    id: str = Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$")
    role: str = Field(min_length=1, max_length=100)
    name: str = Field(default="", max_length=1000)
    text: str = Field(default="", max_length=2000)
    href: str | None = Field(default=None, max_length=4096)
    editable: bool = False
    filled: bool | None = None
    secret: bool = False
    visible: bool = True
    covered: bool = False
    frame_id: str = Field(default="main", min_length=1, max_length=200)

    @property
    def safe(self) -> bool:
        return self.visible and not self.covered and not self.secret


class RecentAction(StrictModel):
    action: Action
    target: str | None = Field(default=None, max_length=128)
    outcome: str | None = Field(default=None, max_length=1000)


class ComputerState(StrictModel):
    task: str = Field(min_length=1, max_length=4000)
    page: PageMetadata
    elements: list[ActionableElement] = Field(default_factory=list, max_length=200)
    page_text: list[str] = Field(default_factory=list, max_length=200)
    recent_actions: list[RecentAction] = Field(default_factory=list, max_length=20)
    legal_actions: list[Action] = Field(min_length=2, max_length=10)

    @field_validator("task")
    @classmethod
    def clean_task(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Task cannot be blank")
        return value

    @field_validator("page_text")
    @classmethod
    def bounded_page_text(cls, values: list[str]) -> list[str]:
        if any(len(value) > 4000 for value in values):
            raise ValueError("Page text entries cannot exceed 4000 characters")
        return values

    @model_validator(mode="after")
    def exact_snapshot(self) -> "ComputerState":
        element_ids = [element.id for element in self.elements]
        if len(element_ids) != len(set(element_ids)):
            raise ValueError("Element IDs must be unique within a snapshot")
        if len(self.legal_actions) != len(set(self.legal_actions)):
            raise ValueError("Legal actions must be unique")
        if len(self.capability_actions) < 2:
            raise ValueError("At least two actions must be executable from this snapshot")
        return self

    @property
    def capability_actions(self) -> list[Action]:
        safe = [element for element in self.elements if element.safe]
        available = {
            "click": bool(safe),
            "type": any(element.editable for element in safe),
            "scroll_up": self.page.can_scroll_up,
            "scroll_down": self.page.can_scroll_down,
            "go_back": self.page.can_go_back,
        }
        return [
            action for action in self.legal_actions if action not in available or available[action]
        ]

    @property
    def target_candidates(self) -> list[ActionableElement]:
        if not TARGET_ACTIONS.intersection(self.capability_actions):
            return []
        return [
            element
            for element in self.elements
            if element.safe and ("click" in self.capability_actions or element.editable)
        ]


class DecideRequest(ComputerState):
    provider: ProviderName = "pi"
    confidence_threshold: float = Field(default=0.65, ge=0.40, le=1)
    questions: Questions | None = None

    @model_validator(mode="after")
    def valid_spec(self) -> "DecideRequest":
        if self.questions is not None:
            action = self.questions.get("action")
            target = self.questions.get("target")
            satisfied = self.questions.get("satisfied")
            if (
                not isinstance(action, ChoiceQuestion)
                or not isinstance(target, ChoiceQuestion)
                or not isinstance(satisfied, NoulQuestion)
            ):
                raise ValueError("Keep action and target as Choice and satisfied as Noul")
            from decision_playgrounds.playgrounds.computer_use.questions import (
                ACTION_CRITERIA,
                TARGET_TEMPLATE,
            )

            if set(action.criteria) != set(ACTION_CRITERIA):
                raise ValueError("Action options must match supported browser actions")
            if target.criteria != TARGET_TEMPLATE:
                raise ValueError("Target options and descriptions are generated from the snapshot")
        return self


class ChoiceResult(StrictModel):
    choice: str
    selected_probability: float = Field(ge=0, le=1)
    probabilities: dict[str, float]


class SatisfactionResult(StrictModel):
    yes_probability: float = Field(ge=0, le=1)


class DecisionResponse(StrictModel):
    provider: ProviderName
    status: Literal["execute", "escalate", "done"]
    action: Action
    target_id: str | None
    confidence: float = Field(ge=0, le=1)
    rationale: str | None
    question_version: str
    policy_version: str
    answers: dict[str, ChoiceResult | SatisfactionResult]
    probabilities: dict[str, float]
    usage: dict[str, Any]
    spec_answers: dict[str, Any] = Field(default_factory=dict)
