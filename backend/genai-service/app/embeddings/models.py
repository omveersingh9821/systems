"""Provider-neutral embedding domain results."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class EmbeddingUsage:
    prompt_tokens: int = 0
    total_tokens: int = 0

    def __add__(self, other: "EmbeddingUsage") -> "EmbeddingUsage":
        return EmbeddingUsage(
            prompt_tokens=self.prompt_tokens + other.prompt_tokens,
            total_tokens=self.total_tokens + other.total_tokens,
        )


@dataclass(frozen=True)
class EmbeddingResult:
    vector: list[float]
    dimensions: int
    model: str
    usage: EmbeddingUsage | None = None


@dataclass(frozen=True)
class BatchEmbeddingResult:
    embeddings: list[EmbeddingResult] = field(default_factory=list)
    dimensions: int = 0
    model: str = ""
    usage: EmbeddingUsage | None = None
