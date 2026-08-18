"""Provider-neutral vector storage domain."""

from app.vector_store.models import VectorRecord, VectorSearchResult
from app.vector_store.service import VectorStoreService, get_vector_store_service

__all__ = ["VectorRecord", "VectorSearchResult", "VectorStoreService", "get_vector_store_service"]
