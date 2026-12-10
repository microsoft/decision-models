from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from pydantic import TypeAdapter

from decision_playgrounds.core.spec import Questions


@dataclass(frozen=True)
class Profile:
    id: str
    title: str
    description: str
    corpus_title: str
    source_url: str
    questions: Questions
    examples: tuple[dict[str, Any], ...]
    policy: Callable[[dict[str, Any], dict[str, dict[str, Any]]], dict[str, Any]]


def questions(value: dict[str, Any]) -> Questions:
    return TypeAdapter(Questions).validate_python(value)


def choice(answer: dict[str, Any]) -> tuple[str, float]:
    probabilities = answer["probabilities"]
    return answer["value"], max(probabilities.values())
