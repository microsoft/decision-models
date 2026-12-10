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
