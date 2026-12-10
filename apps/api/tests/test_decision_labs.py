from unittest.mock import AsyncMock

from fastapi.testclient import TestClient

from decision_playgrounds.core.config import Settings
from decision_playgrounds.core.spec import question_dict
from decision_playgrounds.main import create_app
from decision_playgrounds.playgrounds.decision_labs.profiles import PROFILES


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


def test_code_reviewer_reports_supported_semantic_defect():
    app = create_app(Settings(_env_file=None))
    with TestClient(app, base_url="http://127.0.0.1:8000") as client:
        app.state.system_one.ask = AsyncMock(
            return_value=(
                {
                    "correctness_risk": noul(0.2),
                    "security_risk": noul(0.95),
                    "reliability_risk": noul(0.1),
                    "maintainability_risk": noul(0.3),
                },
                {"input_tokens": 80},
            )
        )
        response = client.post(
            "/api/code-reviewer/evaluate",
            json={
                "provider": "pi",
                "state": {
                    "filename": "lookup.py",
                    "intent": "Safely load one user.",
                    "code": 'cursor.execute(f"SELECT * FROM users WHERE id = {user_id}")',
                    "context": "user_id comes directly from the request path.",
                    "tests": ["known user"],
                },
                "questions": question_dict(PROFILES["code-reviewer"].questions),
            },
        )
        assert response.status_code == 200
        assert response.json()["decision"]["action"] == "Report security issue"
        assert response.json()["answers"]["security_risk"]["value"] == 0.95


def test_code_reviewer_corpora_cover_snippets_files_and_codebase_sections():
    examples = PROFILES["code-reviewer"].examples
    assert [example["state"]["size"] for example in examples] == ["small", "medium", "large"]
    assert [len(example["state"]["review_units"]) for example in examples] == [5, 6, 10]
    assert {
        unit["language"] for example in examples for unit in example["state"]["review_units"]
    } >= {"go", "java", "python", "rust", "sql", "typescript"}
    for example in examples:
        units = example["state"]["review_units"]
        assert len({unit["id"] for unit in units}) == len(units)
        assert all(set(unit) == {"id", "section", "filename", "language", "code"} for unit in units)


def test_product_onboarding_exposes_one_approved_interactive_form():
    profile = PROFILES["product-onboarding"]
    assert profile.corpus_title == "Onboarding form"
    assert len(profile.examples) == 1
    state = profile.examples[0]["state"]
    assert state["answers"] == {}
    assert [field["id"] for field in state["form"]] == [
        "identity",
        "goal",
        "interests",
        "connections",
        "participation",
        "visibility",
    ]
    assert all(len(field["options"]) == 4 for field in state["form"])
    assert set(profile.questions["next_question"].criteria) == {
        "goal",
        "interests",
        "connections",
        "participation",
        "visibility",
    }
    assert set(profile.questions["onboarding_path"].criteria) == {
        "creator",
        "professional",
        "community",
        "explorer",
    }
