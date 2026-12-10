from playgrounds.image_classifier.backend.food_profiler.schemas import CatalogIngredient

VERSION = "macro-predictor-v1"
PORTIONS = {
    "tiny": (0, 25),
    "small": (25, 75),
    "medium": (75, 150),
    "large": (150, 250),
    "very_large": (250, 400),
}
CONTEXT = (
    "Inspect only the supplied meal photo. Classify visible food, not a typical recipe. "
    "Do not invent hidden ingredients, oils or sauces. There is no known physical scale: "
    "portion estimates are rough visual serving estimates, not measurements. "
    "If identity or quantity is not supported, retain uncertainty."
)


def presence_packet(catalog: list[CatalogIngredient]) -> tuple[dict, dict]:
    state = {
        "task": CONTEXT,
        "candidate_foods": [{"id": item.id, "name": item.name} for item in catalog],
    }
    questions = {
        item.id: {
            "type": "noul",
            "instructions": f"Is {item.name} visibly present as food on this plate?",
            "criteria": {
                "true": f"Visible appearance supports {item.name}, including a cut or cooked form.",
                "false": (
                    f"No visible evidence of {item.name}. A possible hidden recipe ingredient "
                    "or a similar-looking different food does not establish presence."
                ),
            },
        }
        for item in catalog
    }
    questions["unmapped"] = {
        "type": "noul",
        "instructions": (
            "Is any visible food component on the plate NOT represented by candidate_foods?"
        ),
        "criteria": {
            "true": "At least one visible food component is outside the candidate food inventory.",
            "false": "Every visible food component is represented; ignore the plate and utensils.",
        },
    }
    return state, questions


def portion_packet(selected: list[dict]) -> tuple[dict, dict]:
    state = {"task": CONTEXT, "recognized_foods": selected}
    questions = {
        item["id"]: {
            "type": "choice",
            "instructions": (
                f"Estimate the TOTAL edible mass of all visible {item['name']} on this plate "
                f"in grams. This follows the actual recognition probability "
                f"{item['presence_probability']:.3f}; do not assume recognition is correct. "
                "Choose unknown if the food cannot be located, its mass is not estimable "
                "from visual serving cues, or it exceeds 400 g."
            ),
            "criteria": {
                **{
                    label: (
                        f"The visible {item['name']} weighs more than {low} g "
                        f"through {high} g, approximately."
                    )
                    for label, (low, high) in PORTIONS.items()
                },
                "unknown": (
                    f"The visible {item['name']} cannot be identified or quantified, "
                    "or the mass is beyond the largest bin. Do not force a numeric estimate."
                ),
            },
        }
        for item in selected
    }
    return state, questions
