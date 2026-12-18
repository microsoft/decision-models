from unittest.mock import AsyncMock

import pytest


@pytest.mark.parametrize(
    ("path", "body"),
    [
        (
            "/api/holiday/leftovers",
            {"items": [{"id": "a", "name": "x"}] * 2, "dishes": [{"id": "d", "name": "y"}]},
        ),
        ("/api/holiday/potluck", {"dishes": [{"id": "Bad ID", "text": "Pie"}]}),
        ("/api/holiday/potluck", {"dishes": [{"id": f"d{i}", "text": "Pie"} for i in range(17)]}),
        (
            "/api/holiday/cozy",
            {"activities": [], "participants": [{"id": "a", "name": "A", "likes": ""}]},
        ),
    ],
)
def test_invalid_scenes_are_rejected_before_any_model_call(client, path, body):
    client.app.state.system_one.ask = AsyncMock()
    response = client.post(path, json=body)
    assert response.status_code == 422
    client.app.state.system_one.ask.assert_not_called()


def test_live_calls_fail_explicitly_without_foundry_configuration(client):
    response = client.post("/api/holiday/potluck", json={"dishes": [{"id": "a", "text": "Pie"}]})
    assert response.status_code == 503
    assert response.json()["code"] == "foundry_not_configured"
