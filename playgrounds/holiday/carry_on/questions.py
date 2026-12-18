from typing import Any

GARMENT_SLOTS = {
    "top": "A shirt, t-shirt, blouse, sweater, or other upper-body layer worn indoors.",
    "bottom": "Trousers, jeans, shorts, or a skirt.",
    "dress": "A one-piece dress or jumpsuit.",
    "outer": "A coat, jacket, blazer, or other outer layer.",
    "shoes": "Any footwear.",
    "swim": "Swimwear.",
    "formal": "A suit or formal outfit for weddings, galas, or business meetings.",
    "accessory": "A hat, scarf, gloves, bag, belt, or other accessory.",
    "sleep": "Pajamas, loungewear, or gym clothes.",
}

USEFULNESS_LEVELS = [
    "Useless or inappropriate for this trip.",
    "Unlikely to be worn on this trip.",
    "Might be worn once; nice to have.",
    "Useful; likely worn more than once or for a planned activity.",
    "Essential for the stated purpose of the trip.",
]

CARRY_ON_QUESTIONS: dict[str, Any] = {
    "packable": {
        "type": "noul",
        "instructions": (
            "The image shows one garment or pair of shoes. Can it be folded or rolled into a "
            "standard carry-on suitcase without taking up an unreasonable share of the space? "
            "Bulky winter coats, ski boots, and structured items that must not be crushed are "
            "not packable."
        ),
        "criteria": {
            "true": "Packable: it folds or rolls compactly into a carry-on.",
            "false": "Not packable: too bulky or rigid; it would have to be worn on the plane.",
        },
    },
    "usefulness": {
        "type": "score",
        "instructions": (
            "The state describes a trip. How useful is the pictured item for that trip, given "
            "its purpose, activities, and likely weather?"
        ),
        "criteria": USEFULNESS_LEVELS,
    },
    "slot": {
        "type": "choice",
        "instructions": "What kind of item is pictured?",
        "criteria": GARMENT_SLOTS,
    },
}
