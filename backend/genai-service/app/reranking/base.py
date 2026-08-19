from typing import Protocol
from app.reranking.schemas import RerankCandidate

class Reranker(Protocol):
    name: str
    async def rerank(self,query:str,candidates:list[RerankCandidate],top_k:int)->list[RerankCandidate]: ...
