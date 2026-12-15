from typing import Any

FASHION_LABELS = {
    "t-shirt-top": "A T-shirt, tank top, or other short-sleeved top.",
    "trouser": "A pair of trousers or pants.",
    "pullover": "A pullover, sweater, or long-sleeved knit top.",
    "dress": "A dress.",
    "coat": "A coat or jacket.",
    "sandal": "An open sandal.",
    "shirt": "A collared or button-front shirt.",
    "sneaker": "A sneaker or athletic shoe.",
    "bag": "A handbag, shoulder bag, or similar bag.",
    "ankle-boot": "An ankle boot.",
}

SLIDE_QUALITY_CRITERIA = [
    {
        "id": "spatial-integrity",
        "name": "Spatial integrity",
        "instructions": (
            "Do any separate slide elements visibly collide or get clipped? Inspect every "
            "character, text line, value, chart, shape, container, and slide edge."
        ),
        "options": {
            "clear": (
                "Every character and element is visibly separate. No characters from "
                "different text blocks touch, cross, interleave, or occupy the same space; "
                "nothing is covered or cut off."
            ),
            "crowded": (
                "Gaps are uncomfortably small or boundaries touch, but every glyph and data "
                "mark remains separate and fully visible. If separate text strings interleave "
                "or cross, choose overlapping-or-cropped instead."
            ),
            "overlapping-or-cropped": (
                "Any characters from separate text strings visibly touch, cross, or interleave; "
                "a title and subtitle occupy the same space; a value intrudes into another "
                "label or cell; content crosses a plot or shape; or content is cut off."
            ),
        },
    },
    {
        "id": "text-legibility",
        "name": "Text legibility",
        "instructions": (
            "How legible is the essential text at normal slide-viewing size? Consider font "
            "size, foreground/background contrast, busy backgrounds, and chart labels."
        ),
        "options": {
            "readable": (
                "Every essential text string is comfortably legible and visually separate, "
                "with sufficient size and contrast. No other text is printed through it."
            ),
            "strained": (
                "Essential text is still decipherable but requires effort because characters "
                "from separate strings collide or overprint, or because text is small, faint, "
                "tightly spaced, or on a distracting background."
            ),
            "unreadable": (
                "An essential title, statement, or data label cannot be reliably read or "
                "reconstructed because collision, size, contrast, background, or rendering "
                "obscures it."
            ),
        },
    },
    {
        "id": "content-density",
        "name": "Content density",
        "instructions": (
            "How visually focused or busy is the slide? Judge both total information and "
            "local concentration: inspect whether separate text blocks or objects pile into "
            "the same region, even when the slide contains few words."
        ),
        "options": {
            "focused": (
                "Information is manageable and visually separated. Distinct text blocks and "
                "objects occupy their own regions with open space; no local pileup competes "
                "with the main message."
            ),
            "busy": (
                "The main message remains identifiable, but separate text blocks or objects "
                "are visibly piled into the same local region, including a title printed "
                "through its subtitle, or many elements compete for attention."
            ),
            "overloaded": (
                "Severe visual pileup or too many words, bullets, data points, or objects "
                "prevents a viewer from finding the main message quickly."
            ),
        },
    },
    {
        "id": "visual-hierarchy",
        "name": "Visual hierarchy",
        "instructions": (
            "Are the title, subtitle, and body visually separated into an unambiguous reading "
            "order? Inspect the title area character by character for text intersections, not "
            "only whether the intended order can be guessed."
        ),
        "options": {
            "clear": (
                "Title, subtitle, and body occupy distinct non-overlapping regions; their size "
                "and placement make primary and secondary roles immediate."
            ),
            "weak": (
                "Title, subtitle, and body remain physically separate and the intended order "
                "can be inferred, but competing emphasis, imbalance, or loose grouping makes "
                "it less immediate."
            ),
            "broken": (
                "Choose this if any title characters touch, cross, or interleave with subtitle "
                "characters, even when both can be guessed. Also choose it when the title is "
                "below body content or grouping otherwise destroys the reading order."
            ),
        },
    },
    {
        "id": "style-consistency",
        "name": "Style consistency",
        "instructions": (
            "How cohesive is the slide's visible design system? Compare fonts, colors, "
            "backgrounds, icons, shapes, and repeated component treatments."
        ),
        "options": {
            "cohesive": (
                "Fonts, colors, backgrounds, spacing, alignment, and repeated components form "
                "one coherent system. Title and subtitle treatments occupy intentional, "
                "separate positions."
            ),
            "mixed": (
                "Most styling is related, but one or more visible treatments break the system, "
                "including inconsistent spacing or alignment that makes title and subtitle "
                "collide, or noticeably different fonts, colors, icons, or components."
            ),
            "inconsistent": (
                "Multiple incompatible fonts, colors, backgrounds, spacing rules, alignments, "
                "icons, or component styles make the slide look assembled from unrelated systems."
            ),
        },
    },
]

DEFAULT_CRITERIA = {
    "fashion": [
        {
            "id": "garment-type",
            "name": "Garment type",
            "instructions": (
                "Which Fashion-MNIST category best matches the single visible garment?"
            ),
            "options": FASHION_LABELS,
        }
    ],
    "slide-quality": SLIDE_QUALITY_CRITERIA,
}

STATES = {
    "fashion": {"task": "Classify the single attached Fashion-MNIST garment."},
    "slide-quality": {
        "task": "Assess independent visual qualities of the attached presentation slide."
    },
}


def questions_for(criteria: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    return {
        item["id"]: {
            "type": "choice",
            "instructions": item["instructions"],
            "criteria": item["options"],
        }
        for item in criteria
    }
