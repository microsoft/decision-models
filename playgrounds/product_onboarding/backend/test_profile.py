from decision_playgrounds.shared.decision_labs.profiles import PROFILES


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


def test_onboarding_policy_requires_confidence_in_the_selected_path():
    decision = PROFILES["product-onboarding"].policy(
        {},
        {
            "complete": {"value": 0.9},
            "onboarding_path": {
                "value": "creator",
                "probabilities": {
                    "creator": 0.1,
                    "professional": 0.8,
                    "community": 0.05,
                    "explorer": 0.05,
                },
            },
            "next_question": {"value": "goal", "probabilities": {"goal": 1.0}},
        },
    )
    assert decision["action"] == "Ask goal"
    assert "onboarding-path confidence 10%" in decision["basis"]
