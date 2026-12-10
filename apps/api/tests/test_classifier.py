import asyncio
from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi.testclient import TestClient

from decision_playgrounds.core.config import Settings
from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.main import create_app
from decision_playgrounds.playgrounds.classifier.questions import DEFAULT_QUESTIONS


@pytest.fixture
def app():
    return create_app(Settings(_env_file=None))


@pytest.fixture
def client(app):
    with TestClient(app, base_url="http://127.0.0.1:8000") as client:
        yield client


def answer(choice: str, criteria: dict) -> dict:
    return {
        "type": "choice",
        "choice": choice,
        "probabilities": {key: float(key == choice) for key in criteria},
    }


def test_questions_load_without_credentials_and_live_calls_fail_explicitly(client):
    prompts = client.get("/api/classifier/prompts")
    assert prompts.status_code == 200
    assert prompts.json() == DEFAULT_QUESTIONS
    response = client.post(
        "/api/classifier/classify",
        json={"queries": ["Translate this"], "prompts": prompts.json()},
    )
    assert response.status_code == 503
    assert response.json()["code"] == "foundry_not_configured"
    assert "FOUNDRY_ENDPOINT" in response.json()["detail"]


def test_dimensions_are_batched_and_queries_remain_sequential(client, app):
    active = 0
    maximum = 0

    async def ask(provider, state, questions):
        nonlocal active, maximum
        active += 1
        maximum = max(maximum, active)
        await asyncio.sleep(0)
        active -= 1
        return {
            "requirement": answer("none", questions["requirement"]["criteria"]),
            "breadth": answer("0", questions["breadth"]["criteria"]),
        }, {"input_tokens": 12}

    app.state.system_one.ask = AsyncMock(side_effect=ask)
    response = client.post(
        "/api/classifier/classify",
        json={
            "queries": ["  Translate this  ", "Summarize this"],
            "prompts": DEFAULT_QUESTIONS,
        },
    )
    assert response.status_code == 200
    assert maximum == 1
    assert [row["index"] for row in response.json()["results"]] == [0, 1]
    assert response.json()["results"][0]["requirement"]["label"] == "none"
    calls = app.state.system_one.ask.await_args_list
    assert [call.args[1] for call in calls] == ["Translate this", "Summarize this"]
    assert all(set(call.args[2]) == {"requirement", "breadth"} for call in calls)


@pytest.mark.parametrize("change", ["provider", "labels", "empty", "large"])
def test_invalid_requests_never_dispatch(client, app, change):
    payload = {"queries": ["Hello"], "prompts": DEFAULT_QUESTIONS}
    if change == "provider":
        payload["provider"] = "jev"
    elif change == "labels":
        payload["prompts"] = {
            **DEFAULT_QUESTIONS,
            "breadth": {**DEFAULT_QUESTIONS["breadth"], "criteria": {"0": "None"}},
        }
    elif change == "empty":
        payload["queries"] = [" "]
    else:
        payload["queries"] = ["x" * 4001]
    app.state.system_one.ask = AsyncMock()
    assert client.post("/api/classifier/classify", json=payload).status_code == 422
    app.state.system_one.ask.assert_not_awaited()


def test_malformed_provider_distribution_is_rejected(client, app):
    app.state.system_one.ask = AsyncMock(
        return_value=(
            {
                "requirement": answer("none", DEFAULT_QUESTIONS["requirement"]["criteria"]),
                "breadth": {"type": "choice", "choice": "0", "probabilities": {"0": 0.5}},
            },
            {},
        )
    )
    response = client.post(
        "/api/classifier/classify",
        json={
            "queries": ["Hello"],
            "prompts": DEFAULT_QUESTIONS,
        },
    )
    assert response.status_code == 502
    assert "distribution" in response.json()["detail"]


def test_local_boundary_rejects_cross_origin_bad_host_and_oversized_input(client, app):
    app.state.system_one.ask = AsyncMock()
    payload = {"queries": ["Hello"], "prompts": DEFAULT_QUESTIONS}
    for headers in [
        {"Origin": "https://other.example"},
        {"Sec-Fetch-Site": "cross-site"},
        {"Host": "other.example:8000"},
    ]:
        assert (
            client.post("/api/classifier/classify", json=payload, headers=headers).status_code
            == 403
        )
    assert (
        client.post(
            "/api/classifier/classify", content="{}", headers={"Content-Type": "text/plain"}
        ).status_code
        == 415
    )
    assert (
        client.post(
            "/api/classifier/classify",
            content="x" * 300001,
            headers={"Content-Type": "application/json"},
        ).status_code
        == 413
    )
    app.state.system_one.ask.assert_not_awaited()
    assert client.get("/api/admin").status_code == 404
    assert client.get("/api/image-classifier/classify").status_code == 404


def test_upstream_errors_are_explicit_and_sanitized(client, app):
    app.state.system_one.ask = AsyncMock(
        side_effect=ServiceError(
            429,
            "Foundry is rate limited.",
            code="provider_rate_limited",
        )
    )
    response = client.post(
        "/api/classifier/classify",
        json={
            "queries": ["Hello"],
            "prompts": DEFAULT_QUESTIONS,
        },
    )
    assert response.status_code == 429
    assert response.json()["code"] == "provider_rate_limited"


@pytest.mark.asyncio
async def test_request_body_limit_applies_to_chunked_requests():
    app = create_app(Settings(_env_file=None))

    async def body():
        yield b"x" * 200_000
        yield b"x" * 100_001

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://127.0.0.1:8000"
    ) as client:
        response = await client.post(
            "/api/classifier/classify",
            content=body(),
            headers={"Content-Type": "application/json"},
        )
    assert response.status_code == 413
