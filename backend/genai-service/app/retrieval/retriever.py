"""Backward-compatible retrieval facade over the VectorStore domain."""

from __future__ import annotations

from functools import lru_cache
from typing import Optional

from app.vector_store.service import VectorStoreService, get_vector_store_service
from app.filtering.schemas import RetrievalFilter


class VectorRetriever:
    def __init__(self, service: VectorStoreService | None = None) -> None:
        self._service = service or get_vector_store_service()

    async def ping(self) -> bool:
        return await self._service.ping()

    async def ensure_index(self) -> None:
        await self._service.ensure_ready()

    async def retrieve(
        self,
        query_embedding: list[float],
        top_k: int = 5,
        document_id: Optional[str] = None,
        owner_id: Optional[str] = None,
        metadata_filters: RetrievalFilter | None = None,
    ) -> list[dict]:
        if not owner_id:
            raise ValueError("owner_id is required for vector retrieval")
        results = await self._service.search(
            vector=query_embedding,
            owner_id=owner_id,
            top_k=top_k,
            document_id=document_id,
            metadata_filters=metadata_filters,
        )
        return [{**result.metadata, "score": result.score} for result in results]

    async def delete_document(self, document_id: str, owner_id: str) -> None:
        await self._service.delete_document(document_id, owner_id)


@lru_cache
def get_retriever() -> VectorRetriever:
    return VectorRetriever()
