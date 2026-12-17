"""Typed System One answers for tests; never used by the running app."""

import base64
from io import BytesIO

from PIL import Image


def noul(value: float) -> dict:
    return {"type": "noul", "noul": value}


def score(selected: int, levels: int = 5) -> dict:
    probabilities = {str(index): float(index == selected) for index in range(levels)}
    return {"type": "score", "score": float(selected), "probabilities": probabilities}


def choice(selected: str, labels) -> dict:
    return {
        "type": "choice",
        "choice": selected,
        "probabilities": {label: float(label == selected) for label in labels},
    }


def png() -> str:
    buffer = BytesIO()
    Image.new("RGB", (320, 320), "white").save(buffer, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()
