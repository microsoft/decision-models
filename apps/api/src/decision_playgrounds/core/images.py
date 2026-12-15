import base64
import binascii
import re
import warnings
from io import BytesIO
from typing import Annotated

from PIL import Image, ImageOps
from pydantic import AfterValidator, Field

from decision_playgrounds.core.errors import ServiceError

DATA_URL = re.compile(r"^data:(image/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]*={0,2})$")
MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_SOURCE_PIXELS = 25_000_000
MIN_IMAGE_SIDE = 280
MAX_IMAGE_SIDE = 1568


def validate_image(value: str, *, max_bytes: int = MAX_IMAGE_BYTES) -> str:
    match = DATA_URL.fullmatch(value)
    if not match:
        raise ValueError("Image must be a PNG, JPEG, or WebP data URL")
    try:
        decoded = base64.b64decode(match.group(2), validate=True)
    except (binascii.Error, ValueError) as exc:
        raise ValueError("Image data must be valid base64") from exc
    if not decoded or len(decoded) > max_bytes:
        raise ValueError(f"Image must contain between 1 byte and {max_bytes // (1024 * 1024)} MB")
    return value


ImageDataUrl = Annotated[str, Field(max_length=7_000_000), AfterValidator(validate_image)]


def image_asset(value: str, *, preserve_geometry: bool = False) -> dict[str, str]:
    try:
        validate_image(value)
        encoded = value.split(",", 1)[1]
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(BytesIO(base64.b64decode(encoded))) as source:
                if source.format not in {"PNG", "JPEG", "WEBP"}:
                    raise ServiceError(422, "Image content must be PNG, JPEG, or WebP.")
                if source.width * source.height > MAX_SOURCE_PIXELS:
                    raise ServiceError(
                        413, "Image exceeds the 25 megapixel processing limit. Resize it locally."
                    )
                source.load()
                if (
                    source.format in {"PNG", "JPEG"}
                    and source.mode in {"RGB", "L"}
                    and MIN_IMAGE_SIDE <= min(source.size)
                    and max(source.size) <= MAX_IMAGE_SIDE
                    and source.getexif().get(274, 1) == 1
                ):
                    return {
                        "type": "image",
                        "format": "png" if source.format == "PNG" else "jpeg",
                        "data_base64": encoded,
                    }
                image = ImageOps.exif_transpose(source)
                scale = min(
                    MAX_IMAGE_SIDE / max(image.size),
                    1.0 if preserve_geometry else max(1.0, MIN_IMAGE_SIDE / min(image.size)),
                )
                size = tuple(max(1, round(side * scale)) for side in image.size)
                if size != image.size:
                    image = image.resize(size, Image.Resampling.LANCZOS)
                rgba = image.convert("RGBA")
                canvas = Image.new(
                    "RGB",
                    image.size
                    if preserve_geometry
                    else (max(MIN_IMAGE_SIDE, image.width), max(MIN_IMAGE_SIDE, image.height)),
                    "white",
                )
                canvas.paste(
                    rgba,
                    ((canvas.width - image.width) // 2, (canvas.height - image.height) // 2),
                    rgba,
                )
                output = BytesIO()
                canvas.save(output, format="PNG")
    except (Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
        raise ServiceError(413, "Image exceeds safe decoding limits. Resize it locally.") from exc
    except (OSError, ValueError) as exc:
        raise ServiceError(
            422, "Image could not be decoded as a valid PNG, JPEG, or WebP."
        ) from exc
    return {
        "type": "image",
        "format": "png",
        "data_base64": base64.b64encode(output.getvalue()).decode(),
    }
