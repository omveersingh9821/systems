"""Embedding HTTP request and response schemas."""

from __future__ import annotations

from typing import Optional

from pydantic import BaseModel, Field


class EmbedTextRequest(BaseModel):
    text: str = Field(min_length=1)


class EmbedBatchRequest(BaseModel):
    texts: list[str] = Field(min_length=1)


class EmbeddingUsageResponse(BaseModel):
    prompt_tokens: int
    total_tokens: int


class EmbeddingResponse(BaseModel):
    model: str
    dimensions: int
    vector: list[float]
    usage: Optional[EmbeddingUsageResponse] = None


class BatchEmbeddingResponse(BaseModel):
    model: str
    dimensions: int
    embeddings: list[list[float]]
    usage: Optional[EmbeddingUsageResponse] = None


class DocumentEmbeddingResponse(BaseModel):
    document_id: str
    chunk_count: int
    model: str
    dimensions: int
    status: str
    vectors_stored: int = 0
    usage: Optional[EmbeddingUsageResponse] = None
