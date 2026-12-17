from typing import Any


def leftover_questions(dishes: list[dict[str, Any]]) -> dict[str, Any]:
    """One Noul question per dish; keys are positional so any dish name is a valid key."""
    return {
        f"d{index}": {
            "type": "noul",
            "instructions": (
                f"The state is one item from a home fridge. Could a home cook use this item in "
                f"the dish '{dish['name']}'"
                + (f" (typical ingredients: {dish['needs']})" if dish.get("needs") else "")
                + " as an ingredient or a sensible, everyday substitute for one? Judge the item "
                "itself, not its quantity. Pantry staples like salt, oil, and spices are already "
                "available."
            ),
            "criteria": {
                "true": f"Yes: the item is a natural ingredient or substitute in {dish['name']}.",
                "false": f"No: the item does not belong in {dish['name']}, or would make it odd.",
            },
        }
        for index, dish in enumerate(dishes)
    }
