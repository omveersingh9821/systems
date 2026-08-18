"""Vector-store provider contract."""

from __future__ import annotations

from typing import Any, Protocol, runtime_checkable

from app.vector_store.models import VectorRecord, VectorSearchResult


@runtime_checkable
class VectorStore(Protocol):
    name: str
    dimensions: int

    async def ensure_ready(self) -> None: ...
    async def ping(self) -> bool: ...
    async def upsert(self, records: list[VectorRecord]) -> None: ...
    async def search(
        self,
        vector: list[float],
        top_k: int,
        metadata_filter: dict[str, Any] | None = None,
    ) -> list[VectorSearchResult]: ...
    async def delete(self, metadata_filter: dict[str, Any]) -> None: ...
