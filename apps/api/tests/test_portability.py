import asyncio
import base64
import json
import subprocess
import sys
from io import BytesIO
from unittest.mock import AsyncMock
from uuid import uuid4

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from decision_playgrounds.core.config import ROOT, Settings
from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.core.foundry import Foundry
from decision_playgrounds.main import create_app

BASE = "http://127.0.0.1:8000"


def png():
    buffer = BytesIO()
    Image.new("RGB", (280, 280), "white").save(buffer, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()


def firewall_answers(provider, state, questions):
    return {key: {"type": "noul", "noul": 0.1} for key in questions}, {}


def test_local_batches_stream_replay_after_restart_and_reject_changed_payload(tmp_path):
    config = Settings(_env_file=None, local_data_dir=tmp_path)
    slow, fast = str(uuid4()), str(uuid4())
    body = {
        "execution_id": str(uuid4()),
        "items": [{"id": slow, "state": {"slow": True}}, {"id": fast, "state": {}}],
    }

    async def evaluate(provider, state, questions):
        if state.get("slow"):
            await asyncio.sleep(0.03)
        return firewall_answers(provider, state, questions)

    app = create_app(config)
    with TestClient(app, base_url=BASE) as client:
        app.state.system_one.ask = AsyncMock(side_effect=evaluate)
        response = client.post("/api/firewall/batch", json=body)
        assert response.status_code == 200
        assert response.headers["content-type"].startswith("application/x-ndjson")
        events = [json.loads(line) for line in response.text.splitlines()]
        assert [event["id"] for event in events if event["type"] == "result"] == [fast, slow]
        assert events[-1] == {"type": "done"}
        app.state.system_one.ask.assert_awaited()

    restarted = create_app(config)
    with TestClient(restarted, base_url=BASE) as client:
        restarted.state.system_one.ask = AsyncMock()
        replay = client.post("/api/firewall/batch", json=body)
        assert replay.status_code == 200
        assert [json.loads(line) for line in replay.text.splitlines()] == events
        changed = {**body, "items": [{"id": slow, "state": {}}]}
        assert client.post("/api/firewall/batch", json=changed).status_code == 409
        assert client.post("/api/code-reviewer/batch", json=body).status_code == 409
        restarted.state.system_one.ask.assert_not_awaited()


@pytest.mark.parametrize("interrupted", [False, True])
def test_failed_or_interrupted_batch_is_never_redispatched(interrupted):
    app = create_app(Settings(_env_file=None))
    body = {"execution_id": str(uuid4()), "items": [{"id": str(uuid4()), "state": {}}]}
    with TestClient(app, base_url=BASE) as client:
        app.state.system_one.ask = AsyncMock(
            side_effect=asyncio.CancelledError() if interrupted else ServiceError(504, "Timed out.")
        )
        for _ in range(2):
            response = client.post("/api/firewall/batch", json=body)
            assert response.status_code == 200
            event = json.loads(response.text.splitlines()[0])
            if interrupted:
                assert event["type"] == "error"
                assert "interrupted" in event["detail"]
            else:
                assert event["error"] == "Timed out."
        app.state.system_one.ask.assert_awaited_once()


def test_removed_previews_are_not_exposed_or_dispatched_to_foundry():
    app = create_app(Settings(_env_file=None))
    with TestClient(app, base_url=BASE) as client:
        app.state.system_one.ask = AsyncMock()
        for route, payload in [
            ("extraction/extract", {"state": "Demo", "fields": {"name": {"type": "text"}}}),
            (
                "image-classifier/boxes",
                {
                    "image": png(),
                    "questions": {
                        "target": {"type": "box", "instructions": "Find text in `photo`."}
                    },
                },
            ),
        ]:
            response = client.post(f"/api/{route}", json=payload)
            assert response.status_code == 404
        paths = client.get("/openapi.json").json()["paths"]
        assert "/api/extraction/extract" not in paths
        assert "/api/image-classifier/boxes" not in paths
        app.state.system_one.ask.assert_not_awaited()


@pytest.mark.asyncio
async def test_multimodal_uses_user_deployment_and_shared_assets_without_private_endpoint():
    image = png()

    def respond(request):
        assert str(request.url) == "https://resource.example/providers/microsoft/v1/systemone"
        body = json.loads(request.content)
        assert body["model"] == "image-deployment"
        assert body["state"]["context"] == {"task": "garment"}
        references = body["state"]["images"]
        assert len(references) == len(set(references)) == 2
        assert set(references) == {f"image:{name}" for name in body["assets"]}
        for reference in references:
            assert body["assets"][reference.removeprefix("image:")] == {
                "type": "image",
                "format": "png",
                "data_base64": image.split(",")[1],
            }
        return httpx.Response(200, json={"answers": {"q": {}}, "usage": {}})

    settings = Settings(
        _env_file=None,
        foundry_endpoint="https://resource.example/providers/microsoft",
        foundry_deployment="image-deployment",
    )
    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        foundry = Foundry(settings, client)
        foundry.token.get = AsyncMock(return_value="offline-test-token")
        await foundry.ask_multimodal(
            {"task": "garment"},
            [image, image],
            {"q": {"type": "choice", "criteria": {"shirt": "Shirt", "other": "Other"}}},
        )


@pytest.mark.parametrize("command", ["doctor", "dev", "start"])
def test_launcher_reports_model_level_configuration_errors(command, monkeypatch):
    monkeypatch.setenv("WEB_PORT", "3307")
    monkeypatch.setenv("API_PORT", "3307")
    result = subprocess.run(
        [sys.executable, str(ROOT / "scripts/local.py"), command],
        capture_output=True,
        text=True,
        timeout=10,
        check=False,
    )
    assert result.returncode == 1
    assert "WEB_PORT and API_PORT must differ" in result.stderr
    assert "Traceback" not in result.stderr
