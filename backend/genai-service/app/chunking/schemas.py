"""Typed chunking configuration, intermediate results, and API responses."""
from __future__ import annotations

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field, model_validator


class ChunkingConfig(BaseModel):
    chunk_size: int = Field(gt=0)
    chunk_overlap: int = Field(ge=0)

    @model_validator(mode="after")
    def validate_overlap(self):
        if self.chunk_overlap >= self.chunk_size:
            raise ValueError("chunk_overlap must be smaller than chunk_size")
        return self


class ChunkResult(BaseModel):
    text: str
    token_count: int
    start_offset: int
    end_offset: int
    metadata: dict = Field(default_factory=dict)


class ChunkResponse(BaseModel):
    chunk_id: str
    chunk_index: int
    text: str
    token_count: int
    start_offset: int
    end_offset: int
    character_count: int
    overlap_start_offset: Optional[int] = None
    overlap_end_offset: Optional[int] = None
    overlap_character_count: int = 0
    page_number: Optional[int] = None
    metadata: dict
    created_at: datetime


class ChunkPage(BaseModel):
    items: list[ChunkResponse]
    page: int
    page_size: int
    total: int
    average_tokens: float
    chunk_size: int
    chunk_overlap: int
    chunking_strategy: str = "fixed_size_token_window"
    total_characters: int = 0
    search_query: Optional[str] = None


class DocumentMetadataResponse(BaseModel):
    document_id: str
    filename: str
    content_type: str
    file_size: int
    status: str
    processing_error: Optional[str] = None
    embedding_status: str = "PENDING"
    embedding_model: Optional[str] = None
    embedding_dimensions: Optional[int] = None
    embedding_error: Optional[str] = None
    vector_status: str = "PENDING"
    vector_index: Optional[str] = None
    vector_error: Optional[str] = None
    created_at: datetime
