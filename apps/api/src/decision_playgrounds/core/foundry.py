import json
from typing import Any, Literal
from uuid import uuid4

import httpx
from pydantic import BaseModel
from typesafe_sdk import (
    AsyncTypeSafeClient,
    TypeSafeAPIResponseValidationError,
    TypeSafeError,
)

from decision_playgrounds.core.config import Settings
from decision_playgrounds.core.entra import AzureCliToken
from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.core.images import image_asset
from decision_playgrounds.core.typesafe import SystemOneEnvelope, system_one_client


class ChoiceAnswer(BaseModel):
    type: Literal["choice"]
    choice: str
    probabilities: dict[str, float]


def validate_distribution(values: dict[str, float], expected: set[str]) -> None:
    if (
        set(values) != expected
        or any(not 0 <= value <= 1 for value in values.values())
        or abs(sum(values.values()) - 1) > 0.01 + 1e-12
    ):
        raise ServiceError(502, "Foundry returned an invalid probability distribution.")


class Foundry:
    def __init__(self, settings: Settings, client: httpx.AsyncClient):
        self.settings = settings
        self.client = client
        self.token = AzureCliToken()
        self._sdk: AsyncTypeSafeClient | None = None

    async def close(self) -> None:
        if self._sdk is not None:
            await self._sdk.aclose()

    async def ask(
        self,
        provider: Literal["pi"],
        state: Any,
        questions: dict[str, Any],
        *,
        images: list[str] | None = None,
    ) -> tuple[dict[str, Any], dict[str, Any]]:
        if not self.settings.configured:
            raise ServiceError(
                503,
                "Configure FOUNDRY_ENDPOINT and FOUNDRY_DEPLOYMENT in .env.local, "
                "run az login, and restart make dev.",
                code="foundry_not_configured",
            )
        body = {"model": self.settings.foundry_deployment, "state": state, "questions": questions}
        if images:
            if len(images) > 8:
                raise ServiceError(422, "Multimodal requests support at most eight shared images.")
            assets = {f"image-{uuid4().hex}": image_asset(image) for image in images}
            body.update(
                state={"context": state, "images": [f"image:{name}" for name in assets]},
                assets=assets,
            )
            if len(json.dumps(body, ensure_ascii=False).encode()) > 32 * 1024 * 1024:
                raise ServiceError(413, "The encoded multimodal request exceeds 32 MiB.")
        if self._sdk is None:
            self._sdk = system_one_client(
                self.client,
                base_url=self.settings.foundry_endpoint,
                model=self.settings.foundry_deployment,
                token=self.token.get,
                label="Foundry",
                status_errors={
                    401: ServiceError(
                        503,
                        "Foundry rejected the Azure token. Run az login for its tenant.",
                        code="azure_login_required",
                    ),
                    403: ServiceError(
                        503,
                        "Foundry denied access. Check Cognitive Services User permissions "
                        "and resource network restrictions.",
                        code="azure_access_denied",
                    ),
                },
            )
        for attempt in range(2):
            try:
                result = await self._sdk.system_one(
                    state=body["state"],
                    questions=questions,
                    model=self.settings.foundry_deployment,
                    extra_body={"assets": body["assets"]} if images else None,
                    response_model=SystemOneEnvelope,
                )
                break
            except ServiceError as exc:
                if exc.code != "azure_login_required":
                    raise
                self.token.invalidate()
                if attempt:
                    raise
            except TypeSafeAPIResponseValidationError as exc:
                raise ServiceError(502, "Foundry returned an invalid System One response.") from exc
            except TypeSafeError as exc:
                raise ServiceError(
                    422, "Invalid System One request. Check the state and question definitions."
                ) from exc
        answers, usage = result.answers, result.usage
        if set(answers) != set(questions):
            raise ServiceError(502, "Foundry returned an invalid System One response.")
        return answers, usage

    async def ask_multimodal(
        self, state: Any, images: list[str], questions: dict[str, Any]
    ) -> tuple[dict[str, Any], dict[str, Any]]:
        return await self.ask("pi", state, questions, images=images)
