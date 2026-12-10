import asyncio
from copy import deepcopy
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient
from starlette.requests import Request

from decision_playgrounds.core.config import Settings
from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.main import create_app
from decision_playgrounds.playgrounds.computer_use.questions import (
    ACTION_CRITERIA,
    ACTION_INSTRUCTIONS,
    POLICY_VERSION,
    QUESTION_VERSION,
    SATISFIED_INSTRUCTIONS,
    TARGET_INSTRUCTIONS,
    TARGET_TEMPLATE,
)
from decision_playgrounds.playgrounds.computer_use.router import decide
from decision_playgrounds.playgrounds.computer_use.schemas import ComputerState, DecideRequest


def state() -> dict:
    return {
        "task": "Add the item to the cart",
        "page": {
            "url": "https://example.test/products",
            "title": "Products",
            "viewport": {"width": 1280, "height": 800},
            "can_go_back": False,
            "can_scroll_up": False,
            "can_scroll_down": True,
        },
        "elements": [
            {
                "id": "e12",
                "role": "button",
                "name": "Add to cart",
                "text": "Add to cart",
                "href": None,
                "editable": False,
                "secret": False,
                "visible": True,
                "covered": False,
                "frame_id": "main",
            },
            {
                "id": "e13",
                "role": "textbox",
                "name": "Quantity",
                "editable": True,
                "filled": False,
                "secret": False,
                "visible": True,
                "covered": False,
                "frame_id": "main",
            },
        ],
        "page_text": ["1 item in stock"],
        "recent_actions": [],
        "legal_actions": [
            "click",
            "type",
            "scroll_up",
            "scroll_down",
            "go_back",
            "navigate",
            "done",
            "escalate",
        ],
    }


def choice(selected: str, probabilities: dict[str, float]) -> dict:
    return {
        "type": "choice",
        "choice": selected,
        "confidence": max(probabilities.values()),
        "probabilities": probabilities,
    }


def app_client():
    app = create_app(Settings(_env_file=None))
    return (app, TestClient(app, base_url="http://127.0.0.1:8000"))


def browser_spec():
    return {
        "action": {
            "type": "choice",
            "instructions": ACTION_INSTRUCTIONS,
            "criteria": ACTION_CRITERIA,
        },
        "target": {
            "type": "choice",
            "instructions": TARGET_INSTRUCTIONS,
            "criteria": TARGET_TEMPLATE,
        },
        "satisfied": {
            "type": "noul",
            "instructions": SATISFIED_INSTRUCTIONS,
            "criteria": {
                "true": "The requested outcome is visibly present now.",
                "false": "The outcome is absent, uncertain, or requires another action.",
            },
        },
    }


def test_custom_spec_preserves_bound_targets_gates_and_returns_observations():
    app, client = app_client()
    spec = deepcopy(browser_spec())
    spec["action"]["instructions"] = "Choose the next safe action for state.task."
    spec["progress"] = {
        "type": "score",
        "instructions": "How much of state.task is visibly complete?",
        "criteria": ["No visible progress.", "Complete."],
    }

    async def ask(provider, supplied_state, questions):
        assert "questions" not in supplied_state
        if "action" in questions:
            assert set(questions) == {"action"}
            assert questions["action"]["instructions"] == spec["action"]["instructions"]
            assert "go_back" not in questions["action"]["criteria"]
            assert supplied_state["selected_target"]["id"] == "e12"
            assert (
                supplied_state["elements"]
                == ComputerState.model_validate(state()).model_dump()["elements"]
            )
            return (
                {
                    "action": choice(
                        "done",
                        {
                            key: 1.0 if key == "done" else 0.0
                            for key in questions["action"]["criteria"]
                        },
                    )
                },
                {},
            )
        assert set(questions["target"]["criteria"]) == {"e12", "e13"}
        assert "snapshot-target-1" not in questions["target"]["criteria"]
        return (
            {
                "target": choice("e12", {"e12": 1.0, "e13": 0.0}),
                "satisfied": {"type": "noul", "noul": 0.1},
                "progress": {"type": "score", "score": 1.0, "probabilities": {"0": 0.0, "1": 1.0}},
            },
            {},
        )

    with client:
        app.state.system_one.ask = AsyncMock(side_effect=ask)
        response = client.post("/api/computer/decide", json={**state(), "questions": spec})
    assert response.status_code == 200
    result = response.json()
    assert result["status"] == "escalate"
    assert result["question_version"].endswith("-custom")
    assert result["spec_answers"]["progress"]["value"] == 1.0


def test_default_spec_does_not_change_question_version_or_execution():
    app, client = app_client()
    with client:
        install_answer(app, "click")
        response = client.post(
            "/api/computer/decide", json={**state(), "questions": browser_spec()}
        )
    assert response.status_code == 200
    assert response.json()["status"] == "execute"
    assert response.json()["question_version"] == QUESTION_VERSION


@pytest.mark.parametrize("failed_stage", ["selection", "action"])
def test_pi_424_retries_only_the_failed_stage_and_reports_unknown_retry_usage(
    failed_stage, monkeypatch, caplog
):
    sleep = AsyncMock()
    monkeypatch.setattr("decision_playgrounds.playgrounds.computer_use.router.asyncio.sleep", sleep)
    app, client = app_client()
    counts = {"selection": 0, "action": 0}
    with client:
        install_answer(app, "click")
        answer = app.state.system_one.ask.side_effect

        async def ask(provider, supplied_state, questions):
            stage = "action" if "action" in questions else "selection"
            counts[stage] += 1
            if stage == failed_stage and counts[stage] < 3:
                raise ServiceError(502, "Pi returned HTTP 424.", code="provider_transient_424")
            return await answer(provider, supplied_state, questions)

        app.state.system_one.ask = AsyncMock(side_effect=ask)
        response = client.post("/api/computer/decide", json={"provider": "pi", **state()})
    assert response.status_code == 200
    result = response.json()
    assert result["status"] == "execute"
    assert counts[failed_stage] == 3
    assert counts["action" if failed_stage == "selection" else "selection"] == 1
    assert result["usage"]["provider_retry_count"] == 2
    assert result["usage"]["retry_usage_unknown"] is True
    assert result["usage"]["input_tokens"] == 34
    assert [call.args[0] for call in sleep.await_args_list] == [0.5, 1.0]
    assert "retrying computer-use call 1/2" in caplog.text
    assert "retrying computer-use call 2/2" in caplog.text


def test_pi_424_retry_exhaustion_is_bounded_and_actionable(monkeypatch):
    sleep = AsyncMock()
    monkeypatch.setattr("decision_playgrounds.playgrounds.computer_use.router.asyncio.sleep", sleep)
    app, client = app_client()
    with client:
        ask = AsyncMock(
            side_effect=ServiceError(502, "Pi returned HTTP 424.", code="provider_transient_424")
        )
        app.state.system_one.ask = ask
        response = client.post("/api/computer/decide", json={"provider": "pi", **state()})
    assert response.status_code == 502
    assert "Automatic retries exhausted (3 attempts)" in response.json()["detail"]
    assert ask.await_count == 3
    assert sleep.await_count == 2


@pytest.mark.parametrize("provider,code", [("pi", None)])
def test_no_retries_for_non_transient_errors(provider, code, monkeypatch):
    sleep = AsyncMock()
    monkeypatch.setattr("decision_playgrounds.playgrounds.computer_use.router.asyncio.sleep", sleep)
    app, client = app_client()
    with client:
        ask = AsyncMock(side_effect=ServiceError(502, "A permanent provider error.", code=code))
        app.state.system_one.ask = ask
        response = client.post("/api/computer/decide", json={"provider": provider, **state()})
    assert response.status_code == 502
    assert ask.await_count == 1
    sleep.assert_not_awaited()


@pytest.mark.parametrize("during_backoff", [False, True])
@pytest.mark.parametrize("cancel_handler", [False, True])
async def test_disconnect_cancels_inflight_pi_and_backoff_without_another_stage(
    during_backoff, cancel_handler, monkeypatch
):
    waiting = asyncio.Event()
    cancelled = asyncio.Event()
    disconnect = asyncio.Event()

    async def block(*args):
        waiting.set()
        try:
            await asyncio.Future()
        finally:
            cancelled.set()

    app, _ = app_client()
    app.state.system_one = AsyncMock()
    ask = app.state.system_one.ask
    if during_backoff:
        ask.side_effect = ServiceError(502, "Pi HTTP 424", code="provider_transient_424")
        monkeypatch.setattr(
            "decision_playgrounds.playgrounds.computer_use.router.asyncio.sleep", block
        )
    else:
        ask.side_effect = block

    async def receive():
        await disconnect.wait()
        return {"type": "http.disconnect"}

    request = Request({"type": "http", "app": app}, receive=receive)
    task = asyncio.create_task(decide(DecideRequest.model_validate(state()), request))
    await asyncio.wait_for(waiting.wait(), timeout=2)
    if cancel_handler:
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await asyncio.wait_for(task, timeout=2)
    else:
        disconnect.set()
        with pytest.raises(ServiceError) as error:
            await asyncio.wait_for(task, timeout=2)
        assert error.value.status == 499
    assert cancelled.is_set()
    ask.assert_awaited_once()


def test_browser_control_types_and_actions_cannot_be_replaced():
    app, client = app_client()
    with client:
        app.state.system_one.ask = AsyncMock()
        for key in ("action", "target", "satisfied"):
            spec = deepcopy(browser_spec())
            del spec[key]
            assert (
                client.post("/api/computer/decide", json={**state(), "questions": spec}).status_code
                == 422
            )
        spec = deepcopy(browser_spec())
        spec["action"]["criteria"]["delete_files"] = "Delete everything."
        assert (
            client.post("/api/computer/decide", json={**state(), "questions": spec}).status_code
            == 422
        )
        app.state.system_one.ask.assert_not_called()


def install_answer(
    app, action: str, action_probability=0.9, target="e12", target_probability=0.8, satisfied=0.1
):

    async def ask(provider, supplied_state, questions):
        answers = {}
        if "action" in questions:
            action_options = list(questions["action"]["criteria"])
            action_probs = {option: 0.0 for option in action_options}
            action_probs[action] = action_probability
            action_probs["escalate" if action != "escalate" else "done"] += 1 - action_probability
            answers["action"] = choice(action, action_probs)
        if "satisfied" in questions:
            answers["satisfied"] = {"type": "noul", "noul": satisfied}
        if "target" in questions:
            target_options = list(questions["target"]["criteria"])
            target_probs = {option: 0.0 for option in target_options}
            target_probs[target] = target_probability
            other = next(option for option in target_options if option != target)
            target_probs[other] = 1 - target_probability
            answers["target"] = choice(target, target_probs)
        return (answers, {"input_tokens": 17, "output_tokens": 3})

    app.state.system_one.ask = AsyncMock(side_effect=ask)


def test_decide_builds_capability_filtered_typed_questions_and_executes():
    app, client = app_client()
    with client:
        install_answer(app, "click")
        response = client.post("/api/computer/decide", json={"provider": "pi", **state()})
    assert response.status_code == 200
    result = response.json()
    assert result["status"] == "execute"
    assert result["action"] == "click"
    assert result["target_id"] == "e12"
    assert result["confidence"] == 0.8
    assert result["question_version"] == QUESTION_VERSION
    assert result["policy_version"] == POLICY_VERSION
    assert result["usage"] == {
        "input_tokens": 34,
        "output_tokens": 6,
        "calls": [{"input_tokens": 17, "output_tokens": 3}] * 2,
    }
    selection, interaction = app.state.system_one.ask.await_args_list
    provider, supplied_state, questions = selection.args
    assert provider == "pi"
    assert supplied_state == ComputerState.model_validate(state()).model_dump()
    assert list(questions) == ["target", "satisfied"]
    assert set(questions["target"]["criteria"]) == {"e12", "e13"}
    assert "editable, empty" in questions["target"]["criteria"]["e13"]
    assert questions["satisfied"]["type"] == "noul"
    provider, interaction_state, interaction_questions = interaction.args
    assert provider == "pi"
    assert set(interaction_questions) == {"action"}
    assert interaction_state["selected_target"]["id"] == "e12"
    assert "elements" not in interaction_state
    assert "recent_actions" not in interaction_state
    assert interaction_state["page_text"] == supplied_state["page_text"]
    assert set(interaction_questions["action"]["criteria"]) == {
        "click",
        "type",
        "scroll_down",
        "navigate",
        "done",
        "escalate",
    }


def test_single_safe_element_is_selected_by_code_without_target_question():
    payload = state()
    payload["elements"] = payload["elements"][:1]
    payload["legal_actions"] = ["click", "done", "escalate"]
    app, client = app_client()

    async def ask(provider, supplied_state, questions):
        if "satisfied" in questions:
            assert set(questions) == {"satisfied"}
            return ({"satisfied": {"type": "noul", "noul": 0.1}}, {})
        assert set(questions) == {"action"}
        assert supplied_state["selected_target"]["id"] == "e12"
        return ({"action": choice("click", {"click": 0.9, "done": 0.05, "escalate": 0.05})}, {})

    with client:
        app.state.system_one.ask = AsyncMock(side_effect=ask)
        result = client.post("/api/computer/decide", json=payload).json()
    assert result["status"] == "execute"
    assert result["target_id"] == "e12"
    assert result["confidence"] == 0.9


def test_invalid_target_stops_before_dependent_action_call():
    app, client = app_client()
    with client:
        app.state.system_one.ask = AsyncMock(
            return_value=(
                {
                    "target": choice("missing", {"missing": 1.0}),
                    "satisfied": {"type": "noul", "noul": 0.1},
                },
                {},
            )
        )
        response = client.post("/api/computer/decide", json=state())
    assert response.status_code == 502
    assert app.state.system_one.ask.await_count == 1


def test_missing_stage_usage_does_not_report_a_partial_token_total():
    app, client = app_client()
    with client:
        install_answer(app, "click")
        original_ask = app.state.system_one.ask.side_effect

        async def ask(provider, supplied_state, questions):
            answers, usage = await original_ask(provider, supplied_state, questions)
            return (answers, usage if "action" in questions else {})

        app.state.system_one.ask.side_effect = ask
        response = client.post("/api/computer/decide", json=state())
    assert response.status_code == 200
    usage = response.json()["usage"]
    assert usage["calls"] == [{}, {"input_tokens": 17, "output_tokens": 3}]
    assert "input_tokens" not in usage
    assert "output_tokens" not in usage


@pytest.mark.parametrize(
    ("action", "satisfied", "expected"),
    [
        ("done", 0.9, "done"),
        ("done", 0.74, "escalate"),
        ("navigate", 0.1, "escalate"),
        ("escalate", 0.1, "escalate"),
    ],
)
def test_code_owned_policy_controls_terminal_and_escalated_actions(action, satisfied, expected):
    app, client = app_client()
    with client:
        install_answer(app, action, satisfied=satisfied)
        response = client.post("/api/computer/decide", json=state())
    assert response.status_code == 200
    assert response.json()["status"] == expected


def test_low_effective_target_confidence_escalates_instead_of_executing():
    app, client = app_client()
    with client:
        install_answer(app, "click", action_probability=0.9, target_probability=0.6)
        response = client.post("/api/computer/decide", json=state())
    assert response.status_code == 200
    assert response.json()["status"] == "escalate"
    assert response.json()["confidence"] == 0.6


def test_synthetic_fixture_can_opt_into_lower_non_destructive_threshold():
    app, client = app_client()
    with client:
        install_answer(app, "type", action_probability=0.9, target="e13", target_probability=0.55)
        response = client.post(
            "/api/computer/decide", json={"confidence_threshold": 0.4, **state()}
        )
    assert response.status_code == 200
    assert response.json()["status"] == "execute"
    assert response.json()["confidence"] == 0.55


def test_type_target_must_be_editable():
    app, client = app_client()
    with client:
        install_answer(app, "type", target="e12")
        response = client.post("/api/computer/decide", json=state())
    assert response.status_code == 200
    assert response.json()["status"] == "escalate"
    assert "safe and capable" in response.json()["rationale"]


@pytest.mark.parametrize(
    "mutate",
    [
        lambda answers: answers["action"].update(choice="unknown"),
        lambda answers: answers["action"]["probabilities"].pop("done"),
        lambda answers: answers["action"].update(extra=True),
        lambda answers: answers["action"].update(choice="done"),
        lambda answers: answers["satisfied"].update(noul="NaN"),
        lambda answers: answers["satisfied"].update(extra=True),
    ],
)
def test_malformed_answers_never_become_success(mutate):
    app, client = app_client()

    async def ask(provider, supplied_state, questions):
        action_probs = {
            option: 0.0 for option in ComputerState.model_validate(state()).capability_actions
        }
        action_probs["click"] = 0.9
        action_probs["done"] = 0.1
        target_probs = {"e12": 0.0, "e13": 0.0}
        target_probs["e12"] = 0.8
        target_probs["e13"] = 0.2
        answers = {
            "action": choice("click", action_probs),
            "target": choice("e12", target_probs),
            "satisfied": {"type": "noul", "noul": 0.1},
        }
        mutate(answers)
        return ({key: answers[key] for key in questions}, {})

    with client:
        app.state.system_one.ask = AsyncMock(side_effect=ask)
        response = client.post("/api/computer/decide", json=state())
    assert response.status_code == 502


@pytest.mark.parametrize(
    "mutation",
    [
        lambda payload: payload["elements"].append(deepcopy(payload["elements"][0])),
        lambda payload: payload.update(legal_actions=["click", "click"]),
        lambda payload: payload["elements"][1].update(secret=True),
    ],
)
def test_invalid_or_insufficient_snapshots_are_rejected(mutation):
    payload = state()
    mutation(payload)
    if payload["elements"][1].get("secret"):
        payload["legal_actions"] = ["type", "click"]
        payload["elements"] = payload["elements"][1:]
    app, client = app_client()
    with client:
        response = client.post("/api/computer/decide", json=payload)
    assert response.status_code == 422
