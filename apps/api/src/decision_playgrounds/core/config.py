from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[5]
ProviderName = Literal["pi"]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env.local", extra="ignore")

    foundry_endpoint: str = ""
    foundry_deployment: str = ""
    provider_timeout_seconds: float = Field(default=60, ge=1, le=120)
    web_port: int = Field(default=3005, ge=1024, le=65535)
    api_port: int = Field(default=8000, ge=1024, le=65535)
    local_data_dir: Path = ROOT / ".local"

    @field_validator("foundry_endpoint", "foundry_deployment")
    @classmethod
    def strip_setting(cls, value: str) -> str:
        return value.strip().rstrip("/")

    @field_validator("foundry_endpoint")
    @classmethod
    def validate_endpoint(cls, value: str) -> str:
        if not value:
            return value
        url = urlsplit(value)
        if (
            url.scheme != "https"
            or not url.hostname
            or url.username
            or url.password
            or url.query
            or url.fragment
            or not url.path.endswith("/providers/microsoft")
        ):
            raise ValueError(
                "FOUNDRY_ENDPOINT must be an HTTPS URL ending in /providers/microsoft, "
                "without credentials, query, or fragment."
            )
        return value

    @model_validator(mode="after")
    def distinct_ports(self):
        if self.web_port == self.api_port:
            raise ValueError("WEB_PORT and API_PORT must differ.")
        return self

    @property
    def configured(self) -> bool:
        return bool(self.foundry_endpoint and self.foundry_deployment)
