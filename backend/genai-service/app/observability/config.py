"""Validated, privacy-first observability configuration."""
from typing import Literal
from pydantic import BaseModel, Field, model_validator
from app.core.config import Settings, get_settings

class ObservabilityConfig(BaseModel):
    enabled: bool = True
    capture_content: bool = False
    environment: Literal["development", "staging", "production", "test"]
    service_name: str = Field(min_length=1)
    service_version: str = Field(min_length=1)
    langfuse_public_key: str = ""
    langfuse_secret_key: str = ""
    langfuse_base_url: str = "https://cloud.langfuse.com"
    sample_rate: float = Field(default=1.0, ge=0, le=1)

    @model_validator(mode="after")
    def credentials_are_a_pair(self):
        if bool(self.langfuse_public_key) != bool(self.langfuse_secret_key):
            raise ValueError("Langfuse public and secret keys must be configured together")
        return self

    @property
    def langfuse_enabled(self) -> bool:
        return self.enabled and bool(self.langfuse_public_key and self.langfuse_secret_key)

def get_observability_config(settings: Settings | None = None) -> ObservabilityConfig:
    value = settings or get_settings()
    return ObservabilityConfig(enabled=value.observability_enabled,
        capture_content=value.observability_capture_content, environment=value.app_env,
        service_name=value.otel_service_name, service_version=value.app_version,
        langfuse_public_key=value.langfuse_public_key, langfuse_secret_key=value.langfuse_secret_key,
        langfuse_base_url=value.langfuse_base_url, sample_rate=value.langfuse_sample_rate)
