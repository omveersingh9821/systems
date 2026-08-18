"""Validated embedding-domain configuration."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field

from app.core.config import Settings, get_settings
from app.embeddings.exceptions import EmbeddingConfigurationError


class EmbeddingConfig(BaseModel):
    model_config = ConfigDict(frozen=True)

    provider: str
    model: str
    dimensions: int = Field(gt=0)
    batch_size: int = Field(gt=0, le=2048)
    max_inputs: int = Field(gt=0)
    max_retries: int = Field(ge=0, le=10)
    retry_base_seconds: float = Field(ge=0, le=60)


def get_embedding_config(settings: Settings | None = None) -> EmbeddingConfig:
    values = settings or get_settings()
    provider = values.embedding_provider.strip().lower()
    if provider not in {"openai", "litellm"}:
        raise EmbeddingConfigurationError(
            f"Unsupported embedding provider '{provider}'. Configured providers: openai, litellm."
        )
    return EmbeddingConfig(
        provider=provider,
        model=values.embedding_model,
        dimensions=values.embedding_dimensions,
        batch_size=values.embedding_batch_size,
        max_inputs=values.embedding_max_inputs,
        max_retries=values.embedding_max_retries,
        retry_base_seconds=values.embedding_retry_base_seconds,
    )
