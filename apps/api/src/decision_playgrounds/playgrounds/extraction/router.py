from fastapi import APIRouter, Request

from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.playgrounds.extraction.schemas import (
    ExtractionRequest,
    ExtractionResponse,
)

router = APIRouter(tags=["extraction"])


@router.post(
    "/extraction/extract", response_model=ExtractionResponse, response_model_exclude_unset=True
)
async def extract(payload: ExtractionRequest, request: Request) -> ExtractionResponse:
    raise ServiceError(
        501,
        "Typed-field Extraction requires a private preview API that is not available "
        "through the public Foundry System One deployment. The editor and examples "
        "are available locally; live extraction is not yet supported.",
        code="preview_unavailable",
    )
