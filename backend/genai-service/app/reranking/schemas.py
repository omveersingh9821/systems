from pydantic import BaseModel, Field

class RerankCandidate(BaseModel):
    chunk_id: str = ""
    text: str = ""
    vector_score: float = 0.0
    reranker_score: float | None = None
    final_rank: int | None = None
    data: dict = Field(default_factory=dict)

class RerankResult(BaseModel):
    candidates: list[RerankCandidate]
    provider: str
    failed: bool = False
    fallback_to_vector_ranking: bool = False
