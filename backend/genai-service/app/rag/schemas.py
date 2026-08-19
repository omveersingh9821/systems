from pydantic import BaseModel, Field
from app.llm.schemas import TokenUsage

class SourceChunk(BaseModel):
    chunk_id: str = ""
    document_id: str = ""
    filename: str = "unknown"
    text: str = ""
    score: float = 0.0
    chunk_index: int = 0

class RAGResult(BaseModel):
    answer: str
    sources: list[SourceChunk]
    model: str
    usage: TokenUsage | None = None
    latency: float | None = Field(default=None, ge=0)
    estimated_cost: float | None = Field(default=None, ge=0)
    retry_count: int = 0
    fallback_used: bool = False
