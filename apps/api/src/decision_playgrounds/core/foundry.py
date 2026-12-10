import json
from typing import Any, Literal
from uuid import uuid4

import httpx
from pydantic import BaseModel

from decision_playgrounds.core.config import Settings
from decision_playgrounds.core.entra import AzureCliToken
from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.core.http import post_json
from decision_playgrounds.core.images import image_asset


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
            body.update(state={"context": state, "images": list(assets)}, assets=assets)
            if len(json.dumps(body, ensure_ascii=False).encode()) > 32 * 1024 * 1024:
                raise ServiceError(413, "The encoded multimodal request exceeds 32 MiB.")
        for attempt in range(2):
            token = await self.token.get()
            try:
                data = await post_json(
                    self.client,
                    f"{self.settings.foundry_endpoint}/v1/systemone",
                    headers={"Authorization": f"Bearer {token}"},
                    body=body,
                    aml_model_errors=bool(images),
                    label="Foundry",
                    retry_rate_limits=True,
                    measure_pi=True,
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
                break
            except ServiceError as exc:
                if exc.code != "azure_login_required":
                    raise
                self.token.invalidate()
                if attempt:
                    raise
        answers, usage = data.get("answers"), data.get("usage")
        if (
            not isinstance(answers, dict)
            or set(answers) != set(questions)
            or not all(isinstance(answer, dict) for answer in answers.values())
            or not isinstance(usage, dict)
        ):
            raise ServiceError(502, "Foundry returned an invalid System One response.")
        return answers, usage

    async def ask_multimodal(
        self, state: Any, images: list[str], questions: dict[str, Any]
    ) -> tuple[dict[str, Any], dict[str, Any]]:
        return await self.ask("pi", state, questions, images=images)
