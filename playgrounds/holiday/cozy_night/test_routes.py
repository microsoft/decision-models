from unittest.mock import AsyncMock

from playgrounds.holiday.backend.fakes import score


def test_includes_each_participants_picks_in_their_question(client):
    seen = {}

    async def ask(provider, state, questions):
        seen.update(questions)
        return {"p0": score(4), "p1": score(1)}, {}

    client.app.state.system_one.ask = AsyncMock(side_effect=ask)
    response = client.post(
        "/api/holiday/cozy",
        json={
            "activities": [{"id": "uno", "name": "Uno", "description": "Fast card game"}],
            "participants": [
                {"id": "ana", "name": "Ana", "likes": "Loud games", "loved": ["Charades"]},
                {"id": "ben", "name": "Ben", "likes": "Quiet puzzles", "passed": ["Twister"]},
            ],
        },
    )
    assert response.status_code == 200, response.text
    answer = response.json()["answers"]["uno"]
    assert answer["ana"]["score"] == 4 and answer["ben"]["score"] == 1
    assert "loved: Charades" in seen["p0"]["instructions"]
    assert "pass on: Twister" in seen["p1"]["instructions"]
