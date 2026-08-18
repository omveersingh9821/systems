"""Strategy contract independent of model and vector providers."""
from __future__ import annotations

from typing import Protocol
from app.chunking.schemas import ChunkingConfig, ChunkResult


class ChunkingStrategy(Protocol):
    def chunk(self, text: str, config: ChunkingConfig, metadata: dict | None = None) -> list[ChunkResult]: ...
