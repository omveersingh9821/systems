from typing import Protocol
from app.filtering.schemas import RetrievalFilter
from app.retrieval.schemas import RetrievalCandidate

class VectorSearch(Protocol):
    async def search(self,query:str,filters:RetrievalFilter,limit:int)->list[RetrievalCandidate]:...
class KeywordSearch(Protocol):
    async def search(self,query:str,filters:RetrievalFilter,limit:int)->list[RetrievalCandidate]:...
