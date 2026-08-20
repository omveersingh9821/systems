"""Vector-store orchestration, batching, validation, and tenant filtering."""

from __future__ import annotations

import time
from functools import lru_cache
from typing import Any, Protocol, Sequence

import structlog

from app.core.config import Settings, get_settings
from app.embeddings.models import BatchEmbeddingResult
from app.vector_store.config import VectorStoreConfig, get_vector_store_config
from app.vector_store.exceptions import VectorStoreConfigurationError, VectorStoreValidationError
from app.vector_store.models import VectorRecord, VectorSearchResult
from app.vector_store.providers import PineconeVectorStore, VectorStore
from app.observability import get_observability
from app.filtering.schemas import RetrievalFilter

log = structlog.get_logger()


class VectorChunk(Protocol):
    chunk_id: str
    chunk_index: int
    text: str
    token_count: int
    start_offset: int
    end_offset: int
    chunk_metadata: dict[str, Any]


def build_vector_store(
    config: VectorStoreConfig | None = None,
    settings: Settings | None = None,
) -> VectorStore:
    runtime_settings = settings or get_settings()
    store_config = config or get_vector_store_config(runtime_settings)
    if not runtime_settings.pinecone_api_key:
        raise VectorStoreConfigurationError(
            "PINECONE_API_KEY is required for the configured vector store."
        )
    return PineconeVectorStore(runtime_settings.pinecone_api_key, store_config)


class VectorStoreService:
    def __init__(
        self,
        store: VectorStore | None = None,
        config: VectorStoreConfig | None = None,
    ) -> None:
        self.config = config or get_vector_store_config()
        self.store = store or build_vector_store(self.config)
        if self.store.dimensions != self.config.dimensions:
            raise VectorStoreConfigurationError(
                "Vector store dimensions do not match configured dimensions."
            )

    async def ensure_ready(self) -> None:
        await self.store.ensure_ready()

    async def ping(self) -> bool:
        return await self.store.ping()

    def _validate_record(self, record: VectorRecord) -> None:
        if not record.id:
            raise VectorStoreValidationError("Vector id must not be empty.")
        if len(record.values) != self.config.dimensions:
            raise VectorStoreValidationError(
                f"Vector dimensions mismatch: expected {self.config.dimensions}, "
                f"got {len(record.values)}."
            )

    async def upsert(self, records: Sequence[VectorRecord]) -> int:
        if not records:
            return 0
        for record in records:
            self._validate_record(record)
        started = time.perf_counter()
        with get_observability().span("vector_store.upsert",attributes={"db.system":self.store.name,
                "db.namespace":self.config.index_name,"vector_count":len(records)}) as span:
            for start in range(0, len(records), self.config.upsert_batch_size):
                await self.store.upsert(list(records[start : start + self.config.upsert_batch_size]))
            span.set(latency=time.perf_counter()-started)
        log.info(
            "vector_store.upsert_completed",
            provider=self.store.name,
            index=self.config.index_name,
            vector_count=len(records),
            batch_size=self.config.upsert_batch_size,
            duration=time.perf_counter() - started,
            status="success",
        )
        return len(records)

    async def store_document_chunks(
        self,
        *,
        document_id: str,
        owner_id: str,
        filename: str,
        content_type: str,
        chunks: Sequence[VectorChunk],
        embeddings: BatchEmbeddingResult,
    ) -> int:
        if len(chunks) != len(embeddings.embeddings):
            raise VectorStoreValidationError(
                "Chunk and embedding counts must match before vector storage."
            )
        records = []
        for chunk, embedding in zip(chunks, embeddings.embeddings):
            metadata = {
                **chunk.chunk_metadata,
                "document_id": document_id,
                "owner_id": owner_id,
                "filename": filename,
                "content_type": content_type,
                "chunk_id": chunk.chunk_id,
                "chunk_index": chunk.chunk_index,
                "token_count": chunk.token_count,
                "start_offset": chunk.start_offset,
                "end_offset": chunk.end_offset,
                "text": chunk.text,
                "embedding_model": embeddings.model,
            }
            records.append(VectorRecord(id=chunk.chunk_id, values=embedding.vector, metadata=metadata))
        return await self.upsert(records)

    async def search(
        self,
        *,
        vector: list[float],
        owner_id: str,
        top_k: int,
        document_id: str | None = None,
        metadata_filters: RetrievalFilter | None = None,
    ) -> list[VectorSearchResult]:
        if len(vector) != self.config.dimensions:
            raise VectorStoreValidationError(
                f"Query dimensions mismatch: expected {self.config.dimensions}, got {len(vector)}."
            )
        if top_k <= 0 or top_k > 100:
            raise VectorStoreValidationError("top_k must be between 1 and 100.")
        clauses: list[dict[str, Any]] = [{"owner_id": {"$eq": owner_id}}]
        if document_id:
            clauses.append({"document_id": {"$eq": document_id}})
        filters = metadata_filters
        if filters:
            if filters.organization_id:
                clauses.append({"organization_id": {"$eq": filters.organization_id}})
            if filters.category:
                clauses.append({"category": {"$in": filters.category}})
            if filters.document_type:
                clauses.append({"content_type": {"$in": filters.document_type}})
            if filters.tags:
                clauses.append({"tags": {"$in": filters.tags}})
            if filters.created_from or filters.created_to:
                date_filter = {}
                if filters.created_from: date_filter["$gte"] = filters.created_from.isoformat()
                if filters.created_to: date_filter["$lte"] = filters.created_to.isoformat()
                clauses.append({"created_at": date_filter})
        metadata_filter = clauses[0] if len(clauses) == 1 else {"$and": clauses}
        obs = get_observability()
        started = time.perf_counter()
        with obs.span("vector.search", attributes={
            "db.system": self.store.name,
            "db.namespace": self.config.index_name,
            "vector_store": self.store.name,
            "collection": self.config.index_name,
            "top_k": top_k,
            "filter.present": bool(metadata_filter),
        }) as span:
            try:
                results = await self.store.search(vector, top_k, metadata_filter)
                top_score = max((item.score for item in results), default=None)
                span.set(result_count=len(results), top_score=top_score)
                obs.count("retrieval_results", len(results), vector_store=self.store.name)
                return results
            finally:
                obs.observe("retrieval_latency", time.perf_counter() - started,
                            operation="vector.search", vector_store=self.store.name)
        # The authorization filter values are intentionally never recorded.

    async def delete_document(self, document_id: str, owner_id: str) -> None:
        await self.store.delete(
            {"$and": [
                {"document_id": {"$eq": document_id}},
                {"owner_id": {"$eq": owner_id}},
            ]}
        )


@lru_cache
def get_vector_store_service() -> VectorStoreService:
    return VectorStoreService()
