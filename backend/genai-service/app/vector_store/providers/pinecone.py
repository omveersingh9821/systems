"""Pinecone implementation of the vector-store contract."""

from __future__ import annotations

import asyncio
from typing import Any

from pinecone import Pinecone, ServerlessSpec

from app.vector_store.config import VectorStoreConfig
from app.vector_store.exceptions import VectorStoreUnavailableError
from app.vector_store.models import VectorRecord, VectorSearchResult


class PineconeVectorStore:
    name = "pinecone"

    def __init__(self, api_key: str, config: VectorStoreConfig) -> None:
        self.config = config
        self.dimensions = config.dimensions
        self._client = Pinecone(api_key=api_key)
        self._index = None

    def _get_index(self):
        if self._index is None:
            self._index = self._client.Index(self.config.index_name)
        return self._index

    async def ping(self) -> bool:
        try:
            await asyncio.to_thread(self._client.list_indexes)
            return True
        except Exception as exc:
            raise VectorStoreUnavailableError("Pinecone is unavailable.") from exc

    async def ensure_ready(self) -> None:
        try:
            await asyncio.to_thread(self._ensure_ready_sync)
        except Exception as exc:
            raise VectorStoreUnavailableError("Pinecone index is unavailable.") from exc

    def _ensure_ready_sync(self) -> None:
        existing = [item.name for item in self._client.list_indexes()]
        if self.config.index_name not in existing:
            self._client.create_index(
                name=self.config.index_name,
                dimension=self.config.dimensions,
                metric=self.config.metric,
                spec=ServerlessSpec(cloud=self.config.cloud, region=self.config.region),
            )

    async def upsert(self, records: list[VectorRecord]) -> None:
        vectors = [
            {"id": record.id, "values": record.values, "metadata": record.metadata}
            for record in records
        ]
        try:
            await asyncio.to_thread(
                self._get_index().upsert,
                vectors=vectors,
                namespace=self.config.namespace or None,
            )
        except Exception as exc:
            raise VectorStoreUnavailableError("Pinecone upsert failed.") from exc

    async def search(
        self,
        vector: list[float],
        top_k: int,
        metadata_filter: dict[str, Any] | None = None,
    ) -> list[VectorSearchResult]:
        try:
            response = await asyncio.to_thread(
                self._get_index().query,
                vector=vector,
                top_k=top_k,
                include_metadata=True,
                filter=metadata_filter,
                namespace=self.config.namespace or None,
            )
        except Exception as exc:
            raise VectorStoreUnavailableError("Pinecone query failed.") from exc
        return [
            VectorSearchResult(
                id=match.id,
                score=float(match.score),
                metadata=match.metadata or {},
            )
            for match in response.matches
        ]

    async def delete(self, metadata_filter: dict[str, Any]) -> None:
        try:
            await asyncio.to_thread(
                self._get_index().delete,
                filter=metadata_filter,
                namespace=self.config.namespace or None,
            )
        except Exception as exc:
            raise VectorStoreUnavailableError("Pinecone delete failed.") from exc
