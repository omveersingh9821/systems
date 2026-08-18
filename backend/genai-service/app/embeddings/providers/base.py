"""Provider-neutral embedding contract."""

from typing import Protocol, runtime_checkable

from app.embeddings.models import BatchEmbeddingResult, EmbeddingResult


@runtime_checkable
class EmbeddingProvider(Protocol):
    """A replaceable provider that embeds one API-sized batch at a time."""

    name: str
    model: str
    dimensions: int

    async def embed_text(self, text: str) -> EmbeddingResult:
        """Embed one input."""
        ...

    async def embed_batch(self, texts: list[str]) -> BatchEmbeddingResult:
        """Return normalized embeddings preserving input order."""
        ...
