# ruff: noqa: E501

from typing import Any

from decision_playgrounds.core.spec import Questions
from decision_playgrounds.shared.decision_labs.profile import Profile, choice, questions


def onboarding_policy(_: dict[str, Any], answers: dict[str, dict[str, Any]]) -> dict[str, Any]:
    complete = answers["complete"]["value"]
    onboarding_path, confidence = choice(answers["onboarding_path"])
    next_question, _ = choice(answers["next_question"])
    if complete >= 0.7 and confidence >= 0.6:
        action = f"Personalize for {onboarding_path}"
    else:
        action = f"Ask {next_question}"
    return {
        "action": action,
        "basis": (f"Profile complete {complete:.0%}; onboarding-path confidence {confidence:.0%}."),
    }


CONFIGURATOR_QUESTIONS: Questions = questions(
    {
        "next_question": {
            "type": "choice",
            "instructions": (
                "Choose the single unanswered approved question that would most reduce uncertainty "
                "for personalizing this person's social-network onboarding. The current answers "
                "are in state.answers and the "
                "approved form is in state.form. Do not repeat an answered question or invent one."
            ),
            "criteria": {
                "goal": "Ask what this person wants to accomplish on the network.",
                "interests": "Ask which concrete topics this person wants in their feed.",
                "connections": "Ask which kinds of people this person wants to meet or follow.",
                "participation": "Ask how this person expects to participate.",
                "visibility": "Ask how public or private this person's experience should be.",
            },
        },
        "onboarding_path": {
            "type": "choice",
            "instructions": (
                "Choose the best starting experience from state.experiences for this person. Use "
                "only their explicit answers; do not infer demographics or sensitive traits."
            ),
            "criteria": {
                "creator": "Publishing tools, audience building, and creator discovery.",
                "professional": "Industry peers, collaborators, and expert discussions.",
                "community": "Smaller trusted groups, local communities, and shared participation.",
                "explorer": "Topic discovery, learning, and a broad personalized feed.",
            },
        },
        "complete": {
            "type": "noul",
            "instructions": (
                "Is there enough explicit information to choose one starting experience without "
                "assuming who this person is or what they want?"
            ),
            "criteria": {
                "true": "The supplied answers distinguish a suitable starting experience.",
                "false": "An unanswered profile question could materially change the experience.",
            },
        },
    }
)


PROFILE = Profile(
    id="product-onboarding",
    title="Product Onboarding",
    description="Onboard users faster with adaptive, personalized questions.",
    corpus_title="Onboarding form",
    source_url="https://madewithjev.com/builds/jevform",
    questions=CONFIGURATOR_QUESTIONS,
    examples=(
        {
            "name": "Interactive onboarding",
            "state": {
                "answers": {},
                "form": [
                    {
                        "id": "identity",
                        "question": "Which description fits you best right now?",
                        "options": [
                            {"id": "creator", "label": "Independent creator or artist"},
                            {"id": "builder", "label": "Founder, operator, or developer"},
                            {
                                "id": "learner",
                                "label": "Student, researcher, or lifelong learner",
                            },
                            {"id": "organizer", "label": "Community organizer or group leader"},
                        ],
                    },
                    {
                        "id": "goal",
                        "question": "What do you most want to do here?",
                        "options": [
                            {"id": "audience", "label": "Build an audience for my work"},
                            {"id": "collaborate", "label": "Meet peers and find collaborators"},
                            {"id": "learn", "label": "Learn from experts and new ideas"},
                            {"id": "belong", "label": "Stay close to a community I care about"},
                        ],
                    },
                    {
                        "id": "interests",
                        "question": "Which topics should shape your starting feed?",
                        "options": [
                            {"id": "technology", "label": "AI, software, and developer tools"},
                            {
                                "id": "business",
                                "label": "Startups, products, and company building",
                            },
                            {"id": "culture", "label": "Art, design, music, and media"},
                            {"id": "science", "label": "Science, education, and public policy"},
                        ],
                    },
                    {
                        "id": "connections",
                        "question": "Who would you most like us to help you discover?",
                        "options": [
                            {"id": "industry", "label": "People in my profession or industry"},
                            {"id": "local", "label": "People and groups near me"},
                            {
                                "id": "creators",
                                "label": "Creators whose work matches my interests",
                            },
                            {
                                "id": "outside",
                                "label": "New voices outside my existing network",
                            },
                        ],
                    },
                    {
                        "id": "participation",
                        "question": "How do you expect to participate most often?",
                        "options": [
                            {"id": "publish", "label": "Publish original posts and projects"},
                            {"id": "discuss", "label": "Join focused discussions"},
                            {"id": "curate", "label": "Share and curate useful links"},
                            {"id": "events", "label": "Host or attend live spaces and events"},
                        ],
                    },
                    {
                        "id": "visibility",
                        "question": "How visible should your activity be by default?",
                        "options": [
                            {"id": "public", "label": "Public and easy to discover"},
                            {"id": "network", "label": "Visible to people I connect with"},
                            {"id": "groups", "label": "Mostly within selected groups"},
                            {"id": "private", "label": "Private until I choose to share"},
                        ],
                    },
                ],
                "experiences": ["creator", "professional", "community", "explorer"],
            },
        },
    ),
    policy=onboarding_policy,
)
