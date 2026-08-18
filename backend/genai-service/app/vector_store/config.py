"""Validated vector-store configuration."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field

from app.core.config import Settings, get_settings
from app.vector_store.exceptions import VectorStoreConfigurationError


class VectorStoreConfig(BaseModel):
    model_config = ConfigDict(frozen=True)

    provider: str
    index_name: str = Field(min_length=1)
    dimensions: int = Field(gt=0)
    metric: str
    cloud: str
    region: str
    namespace: str
    upsert_batch_size: int = Field(gt=0, le=1000)


def get_vector_store_config(settings: Settings | None = None) -> VectorStoreConfig:
    values = settings or get_settings()
    provider = values.vector_store_provider.strip().lower()
    if provider != "pinecone":
        raise VectorStoreConfigurationError(
            f"Unsupported vector store provider '{provider}'. Configured providers: pinecone."
        )
    if values.vector_dimensions != values.embedding_dimensions:
        raise VectorStoreConfigurationError(
            "VECTOR_DIMENSIONS must match EMBEDDING_DIMENSIONS."
        )
    return VectorStoreConfig(
        provider=provider,
        index_name=values.pinecone_index,
        dimensions=values.vector_dimensions,
        metric=values.vector_metric,
        cloud=values.pinecone_cloud,
        region=values.pinecone_region,
        namespace=values.pinecone_namespace,
        upsert_batch_size=values.vector_upsert_batch_size,
    )
