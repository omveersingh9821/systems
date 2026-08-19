"""Validated LLM runtime configuration."""

from pydantic import BaseModel, Field, model_validator
from app.core.config import Settings, get_settings
from app.llm.exceptions import LLMConfigurationError


class LLMConfig(BaseModel):
    provider: str = Field(min_length=1)
    model: str = Field(min_length=1)
    temperature: float = Field(ge=0, le=2)
    max_tokens: int = Field(gt=0)
    timeout: float = Field(gt=0)
    max_retries: int = Field(ge=0, le=10)
    retry_base_seconds: float = Field(gt=0)
    fallback_model: str | None = None

    @model_validator(mode="after")
    def validate_provider(self):
        if self.provider != "litellm":
            raise ValueError("Only the 'litellm' LLM provider is currently supported")
        if self.fallback_model == self.model:
            raise ValueError("Fallback model must differ from the primary model")
        return self


def get_llm_config(settings: Settings | None = None) -> LLMConfig:
    value = settings or get_settings()
    try:
        return LLMConfig(
            provider=value.llm_provider, model=value.llm_model,
            temperature=value.llm_temperature, max_tokens=value.llm_max_tokens,
            timeout=value.llm_timeout_seconds, max_retries=value.llm_max_retries,
            retry_base_seconds=value.llm_retry_base_seconds,
            fallback_model=value.llm_fallback_model or None,
        )
    except ValueError as exc:
        raise LLMConfigurationError("Invalid LLM configuration") from exc
