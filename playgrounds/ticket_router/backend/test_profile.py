from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient

from decision_playgrounds.core.config import Settings
from decision_playgrounds.core.spec import question_dict
from decision_playgrounds.main import create_app
from decision_playgrounds.shared.decision_labs.profiles import PROFILES


def noul(value: float) -> dict:
    return {"type": "noul", "noul": value}


def choice(selected: str, labels: list[str]) -> dict:
    probabilities = {label: 0.0 for label in labels}
    probabilities[selected] = 1.0
    return {"type": "choice", "choice": selected, "probabilities": probabilities}


def score(selected: int, levels: int) -> dict:
    probabilities = {str(index): 0.0 for index in range(levels)}
    probabilities[str(selected)] = 1.0
    return {"type": "score", "score": float(selected), "probabilities": probabilities}


def test_ticket_profile_validates_mixed_answer_types():
    app = create_app(Settings(_env_file=None))
    with TestClient(app, base_url="http://127.0.0.1:8000") as client:
        app.state.system_one.ask = AsyncMock(
            return_value=(
                {
                    "queue": choice("technical", ["billing", "technical", "account"]),
                    "urgency": score(2, 3),
                    "needs_human": noul(0.1),
                },
                {"input_tokens": 20},
            )
        )
        questions = question_dict(PROFILES["ticket-router"].questions)
        questions["queue"]["instructions"] = "Choose the primary team that must act next."
        response = client.post(
            "/api/ticket-router/evaluate",
            json={
                "provider": "pi",
                "state": {"message": "The production API is down.", "status": {"api": "down"}},
                "questions": questions,
            },
        )
        assert response.status_code == 200
        payload = response.json()
        assert payload["decision"]["action"] == "Route to technical"
        assert payload["answers"]["queue"]["confidence"] == 1
        assert payload["answers"]["urgency"]["value"] == 2
        assert (
            app.state.system_one.ask.await_args.args[2]["queue"]["instructions"]
            == "Choose the primary team that must act next."
        )


def test_demo_rejects_question_option_changes():
    with TestClient(
        create_app(Settings(_env_file=None)), base_url="http://127.0.0.1:8000"
    ) as client:
        questions = question_dict(PROFILES["ticket-router"].questions)
        questions["queue"]["criteria"]["sales"] = "Send the ticket to sales."
        response = client.post(
            "/api/ticket-router/evaluate",
            json={"provider": "pi", "state": {"message": "Hello"}, "questions": questions},
        )
        assert response.status_code == 422
        assert "option labels are bound" in response.json()["detail"]


@pytest.mark.parametrize(
    "probabilities,status",
    [
        ({"billing": 0.1, "technical": 0.85, "account": 0.05}, 502),
        ({"billing": 0.5, "technical": 0.5, "account": 0.0}, 200),
        ({"billing": 0.7, "technical": 0.25, "account": 0.05}, 200),
    ],
)
def test_selected_queue_must_have_a_highest_probability_and_uses_its_own_confidence(
    probabilities, status
):
    app = create_app(Settings(_env_file=None))
    with TestClient(app, base_url="http://127.0.0.1:8000") as client:
        app.state.system_one.ask = AsyncMock(
            return_value=(
                {
                    "queue": {
                        "type": "choice",
                        "choice": "billing",
                        "probabilities": probabilities,
                    },
                    "urgency": score(0, 3),
                    "needs_human": noul(0.1),
                },
                {},
            )
        )
        response = client.post(
            "/api/ticket-router/evaluate",
            json={"provider": "pi", "state": {"message": "Help"}},
        )
    assert response.status_code == status
    if status == 200:
        payload = response.json()
        assert payload["answers"]["queue"]["confidence"] == probabilities["billing"]
        assert payload["decision"]["action"] == (
            "Human triage" if probabilities["billing"] < 0.65 else "Route to billing"
        )
    else:
        assert "queue" in response.json()["detail"]


def test_ticket_policy_never_borrows_another_queues_probability():
    decision = PROFILES["ticket-router"].policy(
        {},
        {
            "queue": {
                "value": "billing",
                "probabilities": {"billing": 0.1, "technical": 0.85, "account": 0.05},
            },
            "needs_human": {"value": 0.1},
        },
    )
    assert decision["action"] == "Human triage"
    assert "Queue confidence 10%" in decision["basis"]
