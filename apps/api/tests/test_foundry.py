import asyncio
import json
import logging
import time
from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest
from pydantic import ValidationError

from decision_playgrounds.core.config import Settings
from decision_playgrounds.core.entra import AzureCliToken
from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.core.foundry import Foundry
from decision_playgrounds.core.http import track_pi_calls

QUESTION = {"a": {"type": "noul", "instructions": "Is this a greeting?"}}
REPLY = {"answers": {"a": {"type": "noul", "noul": 0.9}}, "usage": {"input_tokens": 1}}


@pytest.mark.parametrize(
    "endpoint",
    [
        "http://resource.example/providers/microsoft",
        "https://user:secret@resource.example/providers/microsoft",
        "https://resource.example/providers/microsoft?key=secret",
        "https://resource.example/providers/microsoft/v1/systemone",
    ],
)
def test_rejects_invalid_endpoints(endpoint):
    with pytest.raises(ValidationError):
        Settings(_env_file=None, foundry_endpoint=endpoint)


@pytest.mark.asyncio
async def test_wire_contract_and_timing_use_the_developers_deployment():
    def respond(request):
        assert str(request.url) == "https://resource.example/providers/microsoft/v1/systemone"
        assert request.headers["Authorization"] == "Bearer test-token"
        assert json.loads(request.content) == {
            "model": "my-deployment",
            "state": "Hello",
            "questions": QUESTION,
        }
        assert "typesafe" in request.headers["user-agent"]
        return httpx.Response(200, json=REPLY)

    settings = Settings(
        _env_file=None,
        foundry_endpoint="https://resource.example/providers/microsoft",
        foundry_deployment="my-deployment",
    )
    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        provider = Foundry(settings, client)
        provider.token.get = AsyncMock(return_value="test-token")
        with track_pi_calls() as timings:
            answers, usage = await provider.ask("pi", "Hello", QUESTION)
    assert answers == REPLY["answers"]
    assert usage == REPLY["usage"]
    assert len(timings) == 1 and timings[0] >= 0


@pytest.mark.asyncio
async def test_long_retry_after_fails_without_replaying():
    count = 0

    def respond(request):
        nonlocal count
        count += 1
        return httpx.Response(
            429,
            headers={"Retry-After": "120"},
            json={"detail": "private provider message"},
        )

    settings = Settings(
        _env_file=None,
        foundry_endpoint="https://resource.example/providers/microsoft",
        foundry_deployment="mine",
    )
    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        provider = Foundry(settings, client)
        provider.token.get = AsyncMock(return_value="test-token")
        with pytest.raises(ServiceError) as caught:
            await provider.ask("pi", "Hello", QUESTION)
    assert caught.value.status == 429
    assert "private" not in caught.value.message
    assert count == 1


@pytest.mark.asyncio
async def test_rejected_cached_token_is_refreshed_once():
    count = 0

    def respond(request):
        nonlocal count
        count += 1
        if count == 1:
            return httpx.Response(401)
        assert request.headers["Authorization"] == "Bearer refreshed"
        return httpx.Response(200, json=REPLY)

    settings = Settings(
        _env_file=None,
        foundry_endpoint="https://resource.example/providers/microsoft",
        foundry_deployment="mine",
    )
    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        provider = Foundry(settings, client)
        provider.token.get = AsyncMock(side_effect=["revoked", "refreshed", "refreshed"])
        await provider.ask("pi", "Hello", QUESTION)
        await provider.ask("pi", "Hello again", QUESTION)
    assert count == 3


@pytest.mark.parametrize(
    "failure, expected",
    [
        (httpx.ReadTimeout, ServiceError),
        (httpx.ReadError, ServiceError),
        (asyncio.CancelledError, asyncio.CancelledError),
    ],
)
async def test_sdk_never_replays_ambiguous_dispatches_and_does_not_log_bodies(
    failure, expected, caplog
):
    caplog.set_level(logging.DEBUG, logger="typesafe_sdk")
    calls = []

    def respond(request):
        calls.append(request)
        assert "content-encoding" not in request.headers
        assert json.loads(request.content)["state"] == "private-prompt" * 200
        raise failure("private-provider-error")

    settings = Settings(
        _env_file=None,
        foundry_endpoint="https://resource.example/providers/microsoft",
        foundry_deployment="mine",
    )
    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        provider = Foundry(settings, client)
        provider.token.get = AsyncMock(return_value="private-token")
        with pytest.raises(expected) as caught:
            await provider.ask("pi", "private-prompt" * 200, QUESTION)
        await provider.close()
        assert not client.is_closed
    assert len(calls) == 1
    assert "private" not in caplog.text
    if expected is ServiceError:
        assert "private" not in caught.value.message


@pytest.mark.parametrize(
    "reply",
    [
        {"answers": {}, "usage": {}},
        {"answers": {"a": "private-answer"}, "usage": {}},
        {"answers": REPLY["answers"], "usage": None},
    ],
)
async def test_sdk_rejects_malformed_envelopes_with_sanitized_errors(reply):
    async with httpx.AsyncClient(
        transport=httpx.MockTransport(lambda _: httpx.Response(200, json=reply))
    ) as client:
        provider = Foundry(
            Settings(
                _env_file=None,
                foundry_endpoint="https://resource.example/providers/microsoft",
                foundry_deployment="mine",
            ),
            client,
        )
        provider.token.get = AsyncMock(return_value="token")
        with pytest.raises(ServiceError) as caught:
            await provider.ask("pi", "Hello", QUESTION)
        await provider.close()
    assert caught.value.status == 502
    assert "private" not in caught.value.message


async def test_sdk_preserves_optional_answer_fields_and_additional_usage_metadata():
    reply = {
        "answers": {"a": {"type": "score", "score": 0.6, "probabilities": {"0": 0.4, "1": 0.6}}},
        "usage": {"input_tokens": 2, "cached_input_tokens": 1},
    }
    async with httpx.AsyncClient(
        transport=httpx.MockTransport(lambda _: httpx.Response(200, json=reply))
    ) as client:
        provider = Foundry(
            Settings(
                _env_file=None,
                foundry_endpoint="https://resource.example/providers/microsoft",
                foundry_deployment="mine",
            ),
            client,
        )
        provider.token.get = AsyncMock(return_value="token")
        result = await provider.ask(
            "pi",
            "Hello",
            {"a": {"type": "score", "instructions": "Rate it.", "criteria": ["Low", "High"]}},
        )
        await provider.close()
    assert result == (reply["answers"], reply["usage"])


@pytest.mark.asyncio
async def test_cli_token_caches_and_does_not_expose_stderr(monkeypatch):
    import json

    process = SimpleNamespace(
        returncode=0,
        communicate=AsyncMock(
            return_value=(
                json.dumps(
                    {
                        "accessToken": "test-token",
                        "expires_on": time.time() + 3600,
                    }
                ).encode(),
                b"private account details",
            )
        ),
    )
    spawn = AsyncMock(return_value=process)
    monkeypatch.setattr("decision_playgrounds.core.entra.shutil.which", lambda _: "/usr/bin/az")
    monkeypatch.setattr("decision_playgrounds.core.entra.asyncio.create_subprocess_exec", spawn)
    credential = AzureCliToken()
    assert await credential.get() == "test-token"
    assert await credential.get() == "test-token"
    assert spawn.await_count == 1
    credential.invalidate()
    process.returncode = 1
    with pytest.raises(ServiceError) as caught:
        await credential.get()
    assert caught.value.code == "azure_login_required"
    assert "private" not in caught.value.message
