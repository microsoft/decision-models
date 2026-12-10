import asyncio
import logging
import math
import random
import time
from contextlib import contextmanager
from contextvars import ContextVar
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from typing import Any

import httpx

from decision_playgrounds.core.errors import ServiceError

logger = logging.getLogger(__name__)
MAX_RATE_LIMIT_RETRIES = 2
MAX_RETRY_DELAY_SECONDS = 30
_pi_timings: ContextVar[list[float] | None] = ContextVar("pi_timings", default=None)


@contextmanager
def track_pi_calls():
    timings: list[float] = []
    parent = _pi_timings.get()
    token = _pi_timings.set(timings)
    try:
        yield timings
    finally:
        _pi_timings.reset(token)
        if parent is not None:
            parent.extend(timings)


def _is_rate_limited(response: httpx.Response) -> bool:
    return response.status_code == 429 or (
        response.status_code == 424
        and response.headers.get("ms-azureml-model-error-statuscode") == "429"
        and not _is_context_overflow(response)
    )


def _retry_delay(response: httpx.Response, attempt: int) -> float:
    for header, scale in (("retry-after-ms", 0.001), ("retry-after", 1)):
        value = response.headers.get(header)
        if value is None:
            continue
        try:
            delay = float(value) * scale
        except ValueError:
            if header != "retry-after":
                continue
            try:
                date = parsedate_to_datetime(value)
                delay = (date - datetime.now(UTC)).total_seconds()
            except (TypeError, ValueError, OverflowError):
                continue
        if math.isfinite(delay) and delay >= 0:
            return delay
    return random.uniform(0.5 * 2**attempt, 2**attempt)


def _is_context_overflow(response: httpx.Response) -> bool:
    try:
        data = response.json()
    except ValueError:
        return False
    detail = data.get("detail") if isinstance(data, dict) else None
    if not isinstance(detail, str):
        return False
    detail = detail.casefold()
    return "context_length_exceeded" in detail or (
        "maximum context length" in detail
        and "tokens" in detail
        and any(marker in detail for marker in ("prompt contains", "requested", "resulted in"))
    )


async def post_json(
    client: httpx.AsyncClient,
    url: str,
    *,
    headers: dict[str, str],
    body: dict[str, Any],
    label: str,
    params: dict[str, str] | None = None,
    status_errors: dict[int, ServiceError] | None = None,
    aml_model_errors: bool = False,
    retry_rate_limits: bool = False,
    measure_pi: bool = False,
) -> dict[str, Any]:
    try:
        for attempt in range(MAX_RATE_LIMIT_RETRIES + 1):
            for connection_attempt in range(2):
                started = time.perf_counter()
                try:
                    response = await client.post(url, headers=headers, json=body, params=params)
                    break
                except (httpx.ConnectError, httpx.ConnectTimeout) as exc:
                    if connection_attempt:
                        raise
                    logger.warning(
                        "%s connection failed before dispatch (type=%s); retrying once.",
                        label,
                        type(exc).__name__,
                    )
                finally:
                    timings = _pi_timings.get()
                    if measure_pi and timings is not None:
                        timings.append((time.perf_counter() - started) * 1000)
                await asyncio.sleep(random.uniform(0.1, 0.3))
            if (
                not retry_rate_limits
                or not _is_rate_limited(response)
                or (status_errors and response.status_code in status_errors)
            ):
                break
            delay = _retry_delay(response, attempt)
            if attempt == MAX_RATE_LIMIT_RETRIES or delay > MAX_RETRY_DELAY_SECONDS:
                logger.warning("%s rate limit persists after %d attempts.", label, attempt + 1)
                raise ServiceError(
                    429,
                    f"{label} is rate limited after {attempt + 1} attempts. Wait before retrying.",
                    code="provider_rate_limited",
                )
            logger.warning(
                "%s rate limited (HTTP %d); retry %d/%d in %.2f seconds.",
                label,
                response.status_code,
                attempt + 1,
                MAX_RATE_LIMIT_RETRIES,
                delay,
            )
            await asyncio.sleep(delay)
        response.raise_for_status()
    except (httpx.ConnectError, httpx.ConnectTimeout) as exc:
        logger.warning("%s connection failed before dispatch (type=%s).", label, type(exc).__name__)
        raise ServiceError(
            502,
            f"Cannot connect to {label}. The connection failed before model dispatch, "
            "including one safe connection retry. Try again when connectivity recovers.",
            code="provider_connection_failed",
        ) from exc
    except httpx.TimeoutException as exc:
        logger.warning("%s request timed out (type=%s).", label, type(exc).__name__)
        raise ServiceError(
            504,
            f"{label} timed out. No automatic replay was made because the request may "
            "already have been sent and usage may be unknown.",
            code="provider_timeout",
        ) from exc
    except httpx.HTTPStatusError as exc:
        status = exc.response.status_code
        if status_errors and status in status_errors:
            raise status_errors[status] from exc
        if status == 424 and _is_context_overflow(exc.response):
            raise ServiceError(
                502,
                f"{label} returned HTTP 424: the request exceeds this deployment's context "
                "length. Compact the rubric or deliberately reduce the supplied input, then "
                "revalidate all calibration controls. Do not retry unchanged or silently "
                "truncate evidence.",
            ) from exc
        if aml_model_errors:
            model_status = exc.response.headers.get("ms-azureml-model-error-statuscode")
            effective_status = (
                int(model_status)
                if status == 424 and model_status in {"400", "401", "403", "413", "429", "503"}
                else status
            )
            if status_errors and effective_status in status_errors:
                raise status_errors[effective_status] from exc
            messages = {
                400: "The provider rejected the request. Check its input requirements.",
                413: "The provider rejected the request size. Reduce the image or request size.",
                429: "Capacity exceeded. Wait before retrying; no automatic retry was made.",
            }
            if effective_status in messages:
                origin = (
                    f"HTTP {status} (model HTTP {effective_status})"
                    if effective_status != status
                    else f"HTTP {status}"
                )
                raise ServiceError(
                    effective_status, f"{label} returned {origin}. {messages[effective_status]}"
                ) from exc
        message = (
            "Check the server-side endpoint, deployment and credentials."
            if status in (400, 401, 403, 404, 422)
            else "Wait before retrying the request."
        )
        retryable = status == 424 and exc.response.headers.get(
            "ms-azureml-model-error-statuscode"
        ) not in {"400", "401", "403", "404", "413", "422"}
        raise ServiceError(
            502,
            f"{label} returned HTTP {status}. {message}",
            code="provider_transient_424" if retryable else None,
        ) from exc
    except httpx.RequestError as exc:
        logger.warning(
            "%s request interrupted (type=%s, cause=%s).",
            label,
            type(exc).__name__,
            type(exc.__cause__).__name__ if exc.__cause__ else "none",
        )
        raise ServiceError(
            502,
            f"The connection to {label} was interrupted. No automatic replay was made "
            "because the request may already have been sent and usage may be unknown.",
            code="provider_request_interrupted",
        ) from exc
    try:
        data = response.json()
    except ValueError as exc:
        raise ServiceError(502, f"{label} returned invalid JSON.") from exc
    if not isinstance(data, dict):
        raise ServiceError(502, f"{label} returned an invalid response object.")
    return data
