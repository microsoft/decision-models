from unittest.mock import AsyncMock

from playgrounds.holiday.backend.fakes import choice, noul
from playgrounds.holiday.potluck.questions import COURSES


def test_classifies_course_and_vegetarian(client):
    async def ask(provider, state, questions):
        return {
            "course": choice("dessert" if "pie" in state else "main", COURSES),
            "vegetarian": noul(0.95),
        }, {}

    client.app.state.system_one.ask = AsyncMock(side_effect=ask)
    response = client.post(
        "/api/holiday/potluck",
        json={"dishes": [{"id": "a", "text": "Pecan pie"}, {"id": "b", "text": "Lasagna"}]},
    )
    assert response.status_code == 200, response.text
    answers = response.json()["answers"]
    assert answers["a"]["course"] == "dessert" and answers["b"]["course"] == "main"
    assert answers["a"]["vegetarian"] == 0.95
