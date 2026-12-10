import asyncio
import json
import logging
import math
import shutil
import time

from decision_playgrounds.core.errors import ServiceError

logger = logging.getLogger(__name__)


class AzureCliToken:
    """Cache tokens from the developer's Azure CLI login, never browser storage."""

    def __init__(self):
        self._token: str | None = None
        self._expires_on = 0.0
        self._lock = asyncio.Lock()

    def invalidate(self) -> None:
        self._token = None

    async def get(self) -> str:
        async with self._lock:
            if self._token and time.time() < self._expires_on - 300:
                return self._token
            az = shutil.which("az")
            if not az:
                raise ServiceError(
                    503, "Install the Azure CLI and run az login.", code="azure_cli_missing"
                )
            process = await asyncio.create_subprocess_exec(
                az,
                "account",
                "get-access-token",
                "--resource",
                "https://cognitiveservices.azure.com",
                "--output",
                "json",
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
            try:
                stdout, _ = await asyncio.wait_for(process.communicate(), timeout=30)
            except (TimeoutError, asyncio.CancelledError) as exc:
                if process.returncode is None:
                    process.kill()
                await process.communicate()
                if isinstance(exc, asyncio.CancelledError):
                    raise
                raise ServiceError(504, "Azure CLI token acquisition timed out.") from exc
            if process.returncode:
                logger.warning("Azure CLI token acquisition exited with %s.", process.returncode)
                raise ServiceError(
                    503,
                    "Azure credentials are unavailable. Run az login for your Foundry tenant.",
                    code="azure_login_required",
                )
            try:
                data = json.loads(stdout)
                token = data["accessToken"]
                expiry = float(data["expires_on"])
                if not isinstance(token, str) or not token or not math.isfinite(expiry):
                    raise ValueError("Invalid token fields")
                if expiry <= time.time():
                    raise ValueError("Expired token")
            except (ValueError, KeyError, TypeError) as exc:
                raise ServiceError(
                    502,
                    "Azure CLI returned an unreadable token. Update Azure CLI and sign in again.",
                ) from exc
            self._token, self._expires_on = token, expiry
            return token
