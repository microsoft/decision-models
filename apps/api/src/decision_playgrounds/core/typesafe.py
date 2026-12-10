import json
import logging
from collections.abc import Awaitable, Callable
from typing import Any

import httpx
import httpx2
from pydantic import BaseModel
from typesafe_sdk import AsyncTypeSafeClient, RetryPolicy

from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.core.http import post_json

# SDK debug records include prompts and responses, not just transport metadata.
logging.getLogger("typesafe_sdk").addFilter(lambda record: record.levelno > logging.DEBUG)


class SystemOneEnvelope(BaseModel):
    answers: dict[str, dict[str, Any]]
    usage: dict[str, Any]


class _PolicyTransport(httpx2.AsyncBaseTransport):
    """Borrow the application's HTTP pool and preserve its execution policy."""

    def __init__(
        self,
        client: httpx.AsyncClient,
        token: Callable[[], Awaitable[str]],
        label: str,
        status_errors: dict[int, ServiceError],
    ):
        self.client = client
        self.token = token
        self.label = label
        self.status_errors = status_errors

    async def handle_async_request(self, request: httpx2.Request) -> httpx2.Response:
        body = json.loads(await request.aread())
        headers = httpx.Headers(request.headers.multi_items())
        headers.pop("content-length", None)
        headers["Authorization"] = f"Bearer {await self.token()}"
        data = await post_json(
            self.client,
            str(request.url),
            headers=dict(headers),
            body=body,
            label=self.label,
            status_errors=self.status_errors,
            aml_model_errors=bool(body.get("assets")),
            retry_rate_limits=True,
            measure_pi=True,
        )
        return httpx2.Response(200, json=data)


def system_one_client(
    client: httpx.AsyncClient,
    *,
    base_url: str,
    model: str,
    token: Callable[[], Awaitable[str]],
    label: str,
    status_errors: dict[int, ServiceError],
) -> AsyncTypeSafeClient:
    return AsyncTypeSafeClient(
        api_key="transport-managed",
        base_url=base_url,
        model=model,
        retry=RetryPolicy(max_retries=0),
        compression=False,
        transport=_PolicyTransport(client, token, label, status_errors),
    )
