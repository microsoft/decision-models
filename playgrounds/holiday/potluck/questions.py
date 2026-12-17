from typing import Any

COURSES = {
    "main": "A main course: a filling, protein- or starch-centred dish people build a plate around "
    "(roast, casserole, lasagna, curry, chili, ham, tamales).",
    "side": "A side dish served alongside mains: potatoes, stuffing, rice, bread, rolls, "
    "mac and cheese, gravy.",
    "veg": "A salad or vegetable-forward dish: green salad, roasted vegetables, slaw, green beans.",
    "dessert": "Something sweet eaten as dessert: pie, cake, cookies, brownies, pudding, candy.",
    "drink": "A beverage: cider, punch, eggnog, soda, wine, coffee, ice.",
    "snack": "A snack or appetizer for grazing: chips, dip, cheese board, nuts, crackers, "
    "deviled eggs.",
}

POTLUCK_QUESTIONS: dict[str, Any] = {
    "course": {
        "type": "choice",
        "instructions": (
            "The state is what one guest said they will bring to a holiday potluck, in their own "
            "words. Which part of the meal does it belong to?"
        ),
        "criteria": COURSES,
    },
    "vegetarian": {
        "type": "noul",
        "instructions": (
            "Is the dish described in the state very likely vegetarian (no meat, poultry, or "
            "fish)? Drinks and most desserts are vegetarian."
        ),
        "criteria": {
            "true": "Vegetarian: contains no meat, poultry, or fish.",
            "false": "Contains, or very likely contains, meat, poultry, or fish.",
        },
    },
}
