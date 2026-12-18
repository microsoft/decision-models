from unittest.mock import AsyncMock

from playgrounds.holiday.backend.fakes import noul


def test_asks_one_call_per_item_with_one_question_per_dish(client):
    calls = []

    async def ask(provider, state, questions):
        calls.append((state, questions))
        return {"d0": noul(0.9 if "rice" in state["fridge_item"] else 0.1), "d1": noul(0.2)}, {}

    client.app.state.system_one.ask = AsyncMock(side_effect=ask)
    response = client.post(
        "/api/holiday/leftovers",
        json={
            "items": [{"id": "rice", "name": "Day-old rice"}, {"id": "jam", "name": "Jam"}],
            "dishes": [
                {"id": "fried-rice", "name": "Fried rice", "needs": "rice, egg"},
                {"id": "soup", "name": "Soup"},
            ],
        },
    )
    assert response.status_code == 200, response.text
    assert response.json()["answers"] == {
        "rice": {"fried-rice": 0.9, "soup": 0.2},
        "jam": {"fried-rice": 0.1, "soup": 0.2},
    }
    assert len(calls) == 2
    assert "Fried rice" in calls[0][1]["d0"]["instructions"]
    assert "rice, egg" in calls[0][1]["d0"]["instructions"]


def test_invalid_model_answers_fail_the_request(client):
    client.app.state.system_one.ask = AsyncMock(
        return_value=({"d0": {"type": "noul", "noul": 2}}, {})
    )
    response = client.post(
        "/api/holiday/leftovers",
        json={"items": [{"id": "a", "name": "Egg"}], "dishes": [{"id": "d", "name": "Omelet"}]},
    )
    assert response.status_code == 502
