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
        import json

        assert str(request.url) == "https://resource.example/providers/microsoft/v1/systemone"
        assert request.headers["Authorization"] == "Bearer test-token"
        assert json.loads(request.content) == {
            "model": "my-deployment",
            "state": "Hello",
            "questions": {"a": {"type": "choice"}},
        }
        return httpx.Response(200, json={"answers": {"a": {}}, "usage": {"input_tokens": 1}})

    settings = Settings(
        _env_file=None,
        foundry_endpoint="https://resource.example/providers/microsoft",
        foundry_deployment="my-deployment",
    )
    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        provider = Foundry(settings, client)
        provider.token.get = AsyncMock(return_value="test-token")
        with track_pi_calls() as timings:
            answers, usage = await provider.ask("pi", "Hello", {"a": {"type": "choice"}})
    assert answers == {"a": {}}
    assert usage == {"input_tokens": 1}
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
            await provider.ask("pi", "Hello", {})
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
        return httpx.Response(200, json={"answers": {}, "usage": {}})

    settings = Settings(
        _env_file=None,
        foundry_endpoint="https://resource.example/providers/microsoft",
        foundry_deployment="mine",
    )
    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        provider = Foundry(settings, client)
        provider.token.get = AsyncMock(side_effect=["revoked", "refreshed"])
        await provider.ask("pi", "Hello", {})
    assert count == 2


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
