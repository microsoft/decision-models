import base64
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient

from decision_playgrounds.core.config import Settings
from decision_playgrounds.main import create_app
from decision_playgrounds.playgrounds.image_classifier.questions import (
    DEFAULT_CRITERIA,
    FASHION_LABELS,
    SLIDE_QUALITY_CRITERIA,
)

PNG_DATA_URL = "data:image/png;base64," + base64.b64encode(b"small-png").decode()


def typed_questions():
    return {
        "condition": {
            "type": "noul",
            "instructions": "Is the title visibly clipped?",
            "criteria": {"true": "Clipped.", "false": "Fully visible."},
        },
        "quality": {
            "type": "score",
            "instructions": "How legible is the text?",
            "criteria": ["Unreadable.", "Strained.", "Readable."],
        },
        "category": {
            "type": "choice",
            "instructions": "Choose the visible category.",
            "criteria": {"clear": "Clear.", "crowded": "Crowded."},
        },
    }


def test_native_spec_preserves_camel_case_choice_labels_and_long_instructions():
    app = create_app(Settings(_env_file=None))
    questions = {
        "requirement": {
            "type": "choice",
            "instructions": "A" * 8000,
            "criteria": {"editFileInPlace": "Change a stored file.", "none": "No change needed."},
        }
    }
    with TestClient(app, base_url="http://127.0.0.1:8000") as client:
        app.state.system_one.ask_multimodal = AsyncMock(
            return_value=(
                {
                    "requirement": {
                        "type": "choice",
                        "choice": "editFileInPlace",
                        "probabilities": {"editFileInPlace": 1.0, "none": 0.0},
                    }
                },
                {},
            )
        )
        response = client.post(
            "/api/image-classifier/classify", json={"image": PNG_DATA_URL, "questions": questions}
        )
    assert response.status_code == 200
    assert response.json()["results"][0]["label"] == "editFileInPlace"
    assert app.state.system_one.ask_multimodal.await_args.args[2] == questions


def test_image_classifier_evaluates_all_native_spec_types():
    app = create_app(Settings(_env_file=None))
    answers = {
        "condition": {"type": "noul", "noul": 0.8},
        "quality": {
            "type": "score",
            "score": 1.5,
            "confidence": 0.8,
            "legend": {"0": "Unreadable.", "1": "Strained.", "2": "Readable."},
            "probabilities": {"0": 0.0, "1": 0.5, "2": 0.5},
        },
        "category": {
            "type": "choice",
            "choice": "clear",
            "probabilities": {"clear": 0.8, "crowded": 0.2},
        },
    }
    with TestClient(app, base_url="http://127.0.0.1:8000") as client:
        app.state.system_one.ask_multimodal = AsyncMock(return_value=(answers, {}))
        response = client.post(
            "/api/image-classifier/classify",
            json={"image": PNG_DATA_URL, "questions": typed_questions()},
        )
    assert response.status_code == 200
    results = response.json()["results"]
    assert results[0]["type"] == "noul"
    assert results[0]["value"] == 0.8
    assert "confidence" not in results[0]
    assert results[1]["value"] == 1.5
    assert results[1]["max"] == 2
    assert results[1]["confidence"] == 0.8
    assert results[2]["label"] == "clear"
    assert app.state.system_one.ask_multimodal.await_args.args[2] == typed_questions()


@pytest.mark.parametrize(
    "answer",
    [
        {"type": "score", "score": 3.0, "probabilities": {"0": 0.0, "1": 0.0, "2": 1.0}},
        {"type": "score", "score": 1.0, "probabilities": {"0": 0.5, "1": 0.5}},
        {"type": "score", "score": 1.0, "probabilities": {"0": 0.5, "1": 0.5, "2": 0.5}},
        {
            "type": "score",
            "score": 1.0,
            "legend": {"0": "Different levels.", "1": "Strained.", "2": "Readable."},
            "probabilities": {"0": 0.0, "1": 1.0, "2": 0.0},
        },
    ],
)
def test_image_classifier_rejects_invalid_numeric_answers(answer):
    app = create_app(Settings(_env_file=None))
    with TestClient(app, base_url="http://127.0.0.1:8000") as client:
        app.state.system_one.ask_multimodal = AsyncMock(return_value=({"quality": answer}, {}))
        response = client.post(
            "/api/image-classifier/classify",
            json={"image": PNG_DATA_URL, "questions": {"quality": typed_questions()["quality"]}},
        )
    assert response.status_code == 502


def test_image_classifier_rejects_invalid_specs_before_calling_model():
    app = create_app(Settings(_env_file=None))
    with TestClient(app, base_url="http://127.0.0.1:8000") as client:
        app.state.system_one.ask_multimodal = AsyncMock()
        for question in [
            {"type": "score", "instructions": "Quality?", "criteria": ["One."]},
            {"type": "noul", "instructions": "Present?", "criteria": {"yes": "Yes.", "no": "No."}},
            {"type": "choice", "instructions": "Pick?", "criteria": {"a": "Only one."}},
        ]:
            response = client.post(
                "/api/image-classifier/classify",
                json={"image": PNG_DATA_URL, "questions": {"quality": question}},
            )
            assert response.status_code == 422
        app.state.system_one.ask_multimodal.assert_not_called()


def test_image_classifier_calls_multimodal_pi_with_one_image():
    app = create_app(Settings(_env_file=None))
    probabilities = {label: 0.0 for label in FASHION_LABELS}
    probabilities["bag"] = 1.0
    with TestClient(app, base_url="http://127.0.0.1:8000") as client:
        app.state.system_one.ask_multimodal = AsyncMock(
            return_value=(
                {
                    "garment-type": {
                        "type": "choice",
                        "choice": "bag",
                        "probabilities": probabilities,
                    }
                },
                {"input_tokens": 42, "output_tokens": 1},
            )
        )
        response = client.post("/api/image-classifier/classify", json={"image": PNG_DATA_URL})
    assert response.status_code == 200
    assert response.json()["results"] == [
        {
            "id": "garment-type",
            "name": "Garment type",
            "label": "bag",
            "confidence": 1.0,
            "probabilities": probabilities,
        }
    ]
    call = app.state.system_one.ask_multimodal.await_args
    assert call.args[1] == [PNG_DATA_URL]
    assert set(call.args[2]["garment-type"]["criteria"]) == set(FASHION_LABELS)


def test_image_classifier_uses_slide_quality_rubric():
    app = create_app(Settings(_env_file=None))
    selected = {
        "spatial-integrity": "overlapping-or-cropped",
        "text-legibility": "readable",
        "content-density": "focused",
        "visual-hierarchy": "clear",
        "style-consistency": "cohesive",
    }
    answers = {}
    for criterion in SLIDE_QUALITY_CRITERIA:
        label = selected[criterion["id"]]
        answers[criterion["id"]] = {
            "type": "choice",
            "choice": label,
            "probabilities": {
                option: 1.0 if option == label else 0.0 for option in criterion["options"]
            },
        }
    with TestClient(app, base_url="http://127.0.0.1:8000") as client:
        app.state.system_one.ask_multimodal = AsyncMock(
            return_value=(answers, {"input_tokens": 42, "output_tokens": 5})
        )
        response = client.post(
            "/api/image-classifier/classify", json={"image": PNG_DATA_URL, "task": "slide-quality"}
        )
    assert response.status_code == 200
    assert [result["label"] for result in response.json()["results"]] == list(selected.values())
    call = app.state.system_one.ask_multimodal.await_args
    assert set(call.args[2]) == set(selected)
    assert set(call.args[2]["spatial-integrity"]["criteria"]) == {
        "clear",
        "crowded",
        "overlapping-or-cropped",
    }


def test_image_classifier_uses_custom_criteria():
    app = create_app(Settings(_env_file=None))
    probabilities = {"clean": 0.2, "overlapping": 0.8}
    with TestClient(app, base_url="http://127.0.0.1:8000") as client:
        app.state.system_one.ask_multimodal = AsyncMock(
            return_value=(
                {
                    "collision-check": {
                        "type": "choice",
                        "choice": "overlapping",
                        "probabilities": probabilities,
                    }
                },
                {"input_tokens": 42, "output_tokens": 1},
            )
        )
        response = client.post(
            "/api/image-classifier/classify",
            json={
                "image": PNG_DATA_URL,
                "task": "slide-quality",
                "criteria": [
                    {
                        "id": "collision-check",
                        "name": "Collision check",
                        "instructions": "Do visible elements collide?",
                        "options": [
                            {"label": "clean", "description": "No collisions."},
                            {"label": "overlapping", "description": "Elements visibly overlap."},
                        ],
                    }
                ],
            },
        )
    assert response.status_code == 200
    assert response.json()["results"][0]["label"] == "overlapping"
    call = app.state.system_one.ask_multimodal.await_args
    assert call.args[2]["collision-check"]["criteria"] == {
        "clean": "No collisions.",
        "overlapping": "Elements visibly overlap.",
    }


def test_default_criteria_cover_independent_slide_qualities():
    criteria = DEFAULT_CRITERIA["slide-quality"]
    by_id = {item["id"]: item for item in criteria}
    assert [item["id"] for item in criteria] == [
        "spatial-integrity",
        "text-legibility",
        "content-density",
        "visual-hierarchy",
        "style-consistency",
    ]
    assert "ready-to-present" not in {label for item in criteria for label in item["options"]}
    assert (
        "title and subtitle occupy the same space"
        in by_id["spatial-integrity"]["options"]["overlapping-or-cropped"]
    )
    assert (
        "separate strings collide or overprint" in by_id["text-legibility"]["options"]["strained"]
    )
    assert "title printed through its subtitle" in by_id["content-density"]["options"]["busy"]
    assert (
        "title characters touch, cross, or interleave"
        in by_id["visual-hierarchy"]["options"]["broken"]
    )
    assert "title and subtitle collide" in by_id["style-consistency"]["options"]["mixed"]


def test_image_classifier_rejects_non_image_and_oversized_payloads():
    with TestClient(
        create_app(Settings(_env_file=None)), base_url="http://127.0.0.1:8000"
    ) as client:
        invalid = client.post(
            "/api/image-classifier/classify", json={"image": "data:text/plain;base64,aGVsbG8="}
        )
        oversized = client.post(
            "/api/image-classifier/classify",
            json={
                "image": "data:image/png;base64,"
                + base64.b64encode(b"x" * (5 * 1024 * 1024 + 1)).decode()
            },
        )
    assert invalid.status_code == 422
    assert oversized.status_code == 422
