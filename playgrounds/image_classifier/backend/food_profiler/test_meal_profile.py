import json
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient

from decision_playgrounds.core.config import Settings
from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.main import create_app
from playgrounds.image_classifier.backend.food_profiler.benchmarks import benchmarks, sample_image
from playgrounds.image_classifier.backend.food_profiler.meal_profile import (
    TITLES,
    VERSION,
    WARNINGS,
    profile_packet,
)

LABELS = {
    "content": "food",
    "portion": "medium",
    "protein": "high",
    "carbs": "low",
    "fat": "medium",
    "vegetarian": "contradiction",
    "vegan": "contradiction",
    "keto_style": "unknown",
}


@pytest.fixture
def api():
    app = create_app(Settings(_env_file=None))
    with TestClient(app, base_url="http://127.0.0.1:8000") as client:
        mock = AsyncMock()
        app.state.system_one.ask_multimodal = mock
        yield (client, mock)


def mock_answers(mock, changes=None, probability=0.9):
    labels = {**LABELS, **(changes or {})}

    async def answer(state, images, questions):
        return (
            {
                key: {
                    "type": "choice",
                    "choice": labels[key],
                    "probabilities": {
                        label: probability
                        if label == labels[key]
                        else (1 - probability) / (len(question["criteria"]) - 1)
                        for label in question["criteria"]
                    },
                }
                for key, question in questions.items()
            },
            {"input_tokens": 100, "output_tokens": 8},
        )

    mock.side_effect = answer


def test_one_call_eight_questions_no_ingredient_inventory_or_reference_leak(api):
    client, mock = api
    mock_answers(mock)
    result = client.post("/api/macro-predictor/classify", json={"sample_id": "plate-01"})
    assert result.status_code == 200, result.text
    data = result.json()
    assert data["version"] == VERSION
    assert set(data["assessments"]) == set(TITLES)
    assert data["input_tokens"] == 100 and data["output_tokens"] == 8
    assert len(data["calls"]) == mock.await_count == 1
    state, images, questions = mock.await_args.args
    assert images == [sample_image(benchmarks().samples[0])]
    assert len(questions) == 8
    assert all(q["type"] == "choice" for q in questions.values())
    assert "candidate_foods" not in state and "recognized_foods" not in state
    text = json.dumps([state, questions])
    for forbidden in ("dish_", "plate-01", "nutrition5k", "per_gram", "image_sha256"):
        assert forbidden not in text
    assert "ingredients" not in data and "totals" not in data
    assert data["assessments"]["keto_style"]["label"] == "unknown"


def test_metadata_is_qualitative_and_offline_browsing_has_no_model_calls(api):
    client, mock = api
    data = client.get("/api/macro-predictor/profile").json()
    assert data["version"] == VERSION
    assert len(data["dimensions"]) == 8
    assert "catalog" not in data and "portions" not in data
    assert data["policy"] == {"classification_threshold": 0.6}
    assert (
        client.post("/api/macro-predictor/sample", json={"sample_id": "plate-01"}).status_code
        == 200
    )
    assert (
        client.post("/api/macro-predictor/reference", json={"sample_id": "plate-01"}).status_code
        == 200
    )
    mock.assert_not_awaited()


def test_custom_food_wording_is_used_and_versioned_without_bypassing_policy(api):
    client, mock = api
    state, questions = profile_packet()
    questions["protein"]["instructions"] += " Focus on the visible main serving."
    mock_answers(mock, {"carbs": "high", "keto_style": "compatible", "vegan": "compatible"})
    response = client.post(
        "/api/macro-predictor/classify", json={"sample_id": "plate-01", "questions": questions}
    )
    assert response.status_code == 200
    data = response.json()
    assert data["version"].startswith(f"{VERSION}-custom-")
    assert mock.await_count == 1
    assert mock.await_args.args[0] == state
    assert mock.await_args.args[2] == questions
    assert data["calls"][0]["questions"] == questions
    assert any("not covered by the default calibration" in warning for warning in data["warnings"])
    assert data["assessments"]["keto_style"]["reason"] == "conflicting_judgments"
    assert data["assessments"]["vegan"]["reason"] == "conflicting_judgments"
    repeat = client.post(
        "/api/macro-predictor/classify", json={"sample_id": "plate-01", "questions": questions}
    )
    assert repeat.json()["version"] == data["version"]
    questions["protein"]["instructions"] += " Use visible evidence only."
    changed = client.post(
        "/api/macro-predictor/classify", json={"sample_id": "plate-01", "questions": questions}
    )
    assert changed.json()["version"] != data["version"]


def test_explicit_default_questions_preserve_the_calibrated_packet_and_version(api):
    client, mock = api
    state, questions = profile_packet()
    mock_answers(mock)
    response = client.post(
        "/api/macro-predictor/classify", json={"sample_id": "plate-01", "questions": questions}
    )
    assert response.status_code == 200
    assert response.json()["version"] == VERSION
    assert response.json()["warnings"] == WARNINGS
    assert mock.await_args.args[0] == state
    assert mock.await_args.args[2] == questions


@pytest.mark.parametrize("change", ["missing", "type", "labels", "extra"])
def test_custom_food_spec_rejects_structural_changes_before_model_calls(api, change):
    client, mock = api
    _, questions = profile_packet()
    if change == "missing":
        del questions["content"]
    elif change == "type":
        questions["protein"] = {
            "type": "noul",
            "instructions": "High protein?",
            "criteria": {"true": "Yes.", "false": "No."},
        }
    elif change == "labels":
        questions["protein"]["criteria"]["invented"] = "An unsupported label."
    else:
        questions["extra"] = questions["protein"]
    response = client.post(
        "/api/macro-predictor/classify", json={"sample_id": "plate-01", "questions": questions}
    )
    assert response.status_code == 422
    mock.assert_not_awaited()


@pytest.mark.parametrize("content", ["drink", "both"])
def test_food_drink_and_upload_share_one_open_inventory_pipeline(api, content):
    client, mock = api
    mock_answers(mock, {"content": content})
    result = client.post(
        "/api/macro-predictor/classify", json={"image": sample_image(benchmarks().samples[0])}
    )
    assert result.status_code == 200
    assert result.json()["assessments"]["content"]["label"] == content
    assert "evaluation" not in result.json()


def test_nonfood_makes_all_nutrition_and_diet_fields_not_applicable(api):
    client, mock = api
    mock_answers(mock, {"content": "neither", "vegan": "compatible"})
    data = client.post("/api/macro-predictor/classify", json={"sample_id": "plate-01"}).json()
    assert data["status"] == "not_food"
    for key, judgment in data["assessments"].items():
        if key != "content":
            assert judgment["label"] == "not_applicable"
            assert judgment["reason"] == "not_food"
    assert data["assessments"]["vegan"]["selected_label"] == "compatible"


def test_unknown_content_withholds_other_judgments_without_erasing_native_evidence(api):
    client, mock = api
    mock_answers(mock, {"content": "unknown"})
    data = client.post("/api/macro-predictor/classify", json={"sample_id": "plate-01"}).json()
    assert data["status"] == "abstained"
    assert data["assessments"]["protein"]["label"] == "unknown"
    assert data["assessments"]["protein"]["selected_label"] == "high"
    assert data["assessments"]["protein"]["reason"] == "content_unclear"


@pytest.mark.parametrize(("probability", "expected"), [(0.6, "high"), (0.599, "unknown")])
def test_selected_probability_gate_has_inclusive_boundary(api, probability, expected):
    client, mock = api
    mock_answers(mock, probability=probability)
    data = client.post("/api/macro-predictor/classify", json={"sample_id": "plate-01"}).json()
    assert data["assessments"]["content"]["label"] == ("food" if probability == 0.6 else "unknown")
    assert data["assessments"]["protein"]["label"] == expected


def test_only_low_field_is_withheld_and_probability_is_not_replaced_by_maximum(api):
    client, mock = api
    mock_answers(mock)
    valid = mock.side_effect

    async def low(state, images, questions):
        answers, usage = await valid(state, images, questions)
        answers["protein"]["probabilities"] = {
            label: 0.1 if label == "high" else 0.9 if label == "low" else 0
            for label in questions["protein"]["criteria"]
        }
        return (answers, usage)

    mock.side_effect = low
    data = client.post("/api/macro-predictor/classify", json={"sample_id": "plate-01"}).json()
    assert data["status"] == "partial"
    assert data["assessments"]["protein"]["label"] == "unknown"
    assert data["assessments"]["protein"]["selected_probability"] == 0.1
    assert data["assessments"]["fat"]["label"] == "medium"


@pytest.mark.parametrize(
    ("changes", "field"),
    [
        ({"vegetarian": "contradiction", "vegan": "compatible"}, "vegan"),
        ({"carbs": "high", "keto_style": "compatible"}, "keto_style"),
        ({"protein": "not_applicable"}, "protein"),
    ],
)
def test_conflicting_positive_claims_are_withheld_not_silently_accepted(api, changes, field):
    client, mock = api
    mock_answers(mock, changes)
    data = client.post("/api/macro-predictor/classify", json={"sample_id": "plate-01"}).json()
    assert data["assessments"][field]["label"] == "unknown"
    assert data["assessments"][field]["reason"] == "conflicting_judgments"


@pytest.mark.parametrize("bad", ["missing", "type", "distribution", "unsupported"])
def test_invalid_answers_fail_explicitly_without_retry(api, bad):
    client, mock = api
    mock_answers(mock)
    valid = mock.side_effect

    async def invalid(state, images, questions):
        answers, usage = await valid(state, images, questions)
        if bad == "missing":
            answers.pop("protein")
        elif bad == "type":
            answers["protein"]["type"] = "noul"
        elif bad == "distribution":
            answers["protein"]["probabilities"]["high"] = 2
        else:
            answers["protein"]["choice"] = "invented"
        return (answers, usage)

    mock.side_effect = invalid
    assert (
        client.post("/api/macro-predictor/classify", json={"sample_id": "plate-01"}).status_code
        == 502
    )
    assert mock.await_count == 1


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"sample_id": "plate-99"},
        {"sample_id": "plate-01", "image": "invalid"},
        {"image": "https://example.org/image.png"},
        {"sample_id": "plate-01", "reference": {}},
        {"sample_id": "plate-01", "policy": {"classification_threshold": 0.1}},
    ],
)
def test_invalid_inputs_never_call_model(api, body):
    client, mock = api
    assert client.post("/api/macro-predictor/classify", json=body).status_code == 422
    mock.assert_not_awaited()


def test_transport_failure_never_falls_back_or_retries(api):
    client, mock = api
    mock.side_effect = ServiceError(503, "Multimodal Pi unavailable.")
    assert (
        client.post("/api/macro-predictor/classify", json={"sample_id": "plate-01"}).status_code
        == 503
    )
    assert mock.await_count == 1


def test_packet_does_not_treat_hidden_ingredients_or_low_carb_alone_as_certification():
    state, questions = profile_packet()
    assert "NOT grams" in state["scope"]
    assert (
        "Lean white poultry alone is insufficient"
        in questions["keto_style"]["criteria"]["compatible"]
    )
    assert "Hidden ingredients" in questions["vegan"]["instructions"]
