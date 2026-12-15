import base64
import hashlib
from functools import lru_cache
from io import BytesIO
from pathlib import Path

from PIL import Image

from decision_playgrounds.core.errors import ServiceError
from playgrounds.image_classifier.backend.food_profiler.schemas import Benchmarks, Sample

DATA = Path(__file__).parent / "data"


@lru_cache
def benchmarks() -> Benchmarks:
    return Benchmarks.model_validate_json((DATA / "benchmarks.json").read_text())


def sample_for(sample_id: str) -> Sample:
    for sample in benchmarks().samples:
        if sample.id == sample_id:
            return sample
    raise ServiceError(404, "Unknown Food Profiler sample.")


def _sample_bytes(sample: Sample) -> bytes:
    image = (DATA / f"{sample.id}.png").read_bytes()
    if hashlib.sha256(image).hexdigest() != sample.image_sha256:
        raise ServiceError(500, "The benchmark image failed its integrity check.")
    return image


def sample_image(sample: Sample) -> str:
    return "data:image/png;base64," + base64.b64encode(_sample_bytes(sample)).decode()


@lru_cache
def sample_thumbnail(sample_id: str) -> str:
    output = BytesIO()
    with Image.open(BytesIO(_sample_bytes(sample_for(sample_id)))) as image:
        image.thumbnail((160, 160), Image.Resampling.LANCZOS)
        image.convert("RGB").save(output, format="JPEG", quality=80)
    return "data:image/jpeg;base64," + base64.b64encode(output.getvalue()).decode()
