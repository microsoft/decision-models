from typing import Any

ENJOYMENT_LEVELS = [
    "Would actively dislike it or feel left out.",
    "Would tolerate it but not really enjoy it.",
    "Would have an okay time.",
    "Would clearly enjoy it.",
    "Would love it; it matches what they asked for.",
]


def cozy_questions(participants: list[dict[str, Any]]) -> dict[str, Any]:
    """One Score question per participant, including their own ♥/✕ picks as examples."""
    questions = {}
    for index, person in enumerate(participants):
        examples = ""
        if person.get("loved"):
            examples += f" They said they loved: {', '.join(person['loved'])}."
        if person.get("passed"):
            examples += f" They said they would pass on: {', '.join(person['passed'])}."
        questions[f"p{index}"] = {
            "type": "score",
            "instructions": (
                f"The state describes one activity for a cozy winter night in. How much would "
                f"{person['name']} enjoy it? {person['name']} describes themselves as: "
                f'"{person["likes"]}".{examples} Use their own picks as the strongest signal '
                "of their taste."
            ),
            "criteria": ENJOYMENT_LEVELS,
        }
    return questions
