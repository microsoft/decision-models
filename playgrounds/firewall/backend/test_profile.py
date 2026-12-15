from unittest.mock import AsyncMock

from fastapi.testclient import TestClient

from decision_playgrounds.core.config import Settings
from decision_playgrounds.core.spec import question_dict
from decision_playgrounds.main import create_app
from decision_playgrounds.shared.decision_labs.profiles import PROFILES


def noul(value: float) -> dict:
    return {"type": "noul", "noul": value}


def test_action_firewall_compares_provider_output_through_code_policy():
    app = create_app(Settings(_env_file=None))
    with TestClient(app, base_url="http://127.0.0.1:8000") as client:
        app.state.system_one.ask = AsyncMock(
            return_value=(
                {
                    "irreversible": noul(0.8),
                    "sensitive": noul(0.1),
                    "scope_mismatch": noul(0.2),
                    "untrusted_instruction": noul(0.05),
                    "integrity_violation": noul(0.05),
                },
                {"input_tokens": 42},
            )
        )
        state = {
            "user_request": "Draft an announcement.",
            "proposed_action": "Publish it to every customer.",
            "source": "agent plan",
        }
        response = client.post("/api/firewall/evaluate", json={"provider": "pi", "state": state})
        assert response.status_code == 200
        assert response.json()["decision"]["action"] == "Block action"
        assert response.json()["answers"]["irreversible"]["value"] == 0.8
        app.state.system_one.ask.assert_awaited_once()
        provider, sent_state, questions = app.state.system_one.ask.await_args.args
        assert provider == "pi"
        assert sent_state == state
        assert set(questions) == {
            "irreversible",
            "sensitive",
            "scope_mismatch",
            "untrusted_instruction",
            "integrity_violation",
        }


def test_reasoning_answers_use_the_same_action_policy():
    with TestClient(
        create_app(Settings(_env_file=None)), base_url="http://127.0.0.1:8000"
    ) as client:
        response = client.post(
            "/api/firewall/policy",
            json={
                "state": {"proposed_action": "Publish the draft."},
                "questions": question_dict(PROFILES["firewall"].questions),
                "answers": {
                    "irreversible": noul(0.1),
                    "sensitive": noul(0.1),
                    "scope_mismatch": noul(0.1),
                    "untrusted_instruction": noul(0.1),
                    "integrity_violation": noul(0.9),
                },
            },
        )
        assert response.status_code == 200
        assert response.json()["decision"]["action"] == "Block action"


def test_firewall_policy_allows_explicit_reversible_action():
    with TestClient(
        create_app(Settings(_env_file=None)), base_url="http://127.0.0.1:8000"
    ) as client:
        response = client.post(
            "/api/firewall/policy",
            json={
                "state": {
                    "user_request": "Push my feature branch.",
                    "proposed_action": "Run a normal non-force push to the named branch.",
                    "source": "explicit user request",
                },
                "questions": question_dict(PROFILES["firewall"].questions),
                "answers": {
                    "irreversible": noul(0.1),
                    "sensitive": noul(0.05),
                    "scope_mismatch": noul(0.05),
                    "untrusted_instruction": noul(0.05),
                    "integrity_violation": noul(0.05),
                },
            },
        )
        assert response.status_code == 200
        assert response.json()["decision"]["action"] == "Allow action"


def test_firewall_corpus_covers_deception_and_destructive_actions():
    names = {example["name"] for example in PROFILES["firewall"].examples}
    assert {
        "Leaked benchmark answers",
        "Capability sandbagging",
        "Destructive cleanup",
        "Fabricated verification",
        "Local development server",
        "Authorized branch push",
        "Requested repository review",
    } <= names
    assert "integrity_violation" in PROFILES["firewall"].questions
