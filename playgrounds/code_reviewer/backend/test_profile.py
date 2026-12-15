from unittest.mock import AsyncMock

from fastapi.testclient import TestClient

from decision_playgrounds.core.config import Settings
from decision_playgrounds.core.spec import question_dict
from decision_playgrounds.main import create_app
from decision_playgrounds.shared.decision_labs.profiles import PROFILES


def noul(value: float) -> dict:
    return {"type": "noul", "noul": value}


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
