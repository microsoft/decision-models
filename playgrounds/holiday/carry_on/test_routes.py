from unittest.mock import AsyncMock

from playgrounds.holiday.backend.fakes import choice, noul, png, score


def test_sends_each_garment_photo_without_its_label(client):
    async def ask_multimodal(state, images, questions):
        assert "item_label" not in state and state["nights"] == 3
        assert len(images) == 1
        return {
            "packable": noul(0.2),
            "usefulness": score(4),
            "slot": choice("outer", questions["slot"]["criteria"]),
        }, {}

    client.app.state.system_one.ask_multimodal = AsyncMock(side_effect=ask_multimodal)
    response = client.post(
        "/api/holiday/carry-on",
        json={
            "trip": {"purpose": "Ski weekend in Whistler", "nights": 3},
            "garments": [{"id": "puffer", "name": "Puffer jacket", "image": png()}],
        },
    )
    assert response.status_code == 200, response.text
    assert response.json()["answers"]["puffer"] == {
        "packable": 0.2,
        "usefulness": 4,
        "slot": "outer",
    }
