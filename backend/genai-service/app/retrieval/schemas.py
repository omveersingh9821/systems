from typing import Literal
from pydantic import BaseModel,Field

class RetrievalCandidate(BaseModel):
    chunk_id:str=""
    document_id:str=""
    content:str=""
    metadata:dict=Field(default_factory=dict)
    vector_score:float|None=None
    keyword_score:float|None=None
    vector_rank:int|None=None
    keyword_rank:int|None=None
    fusion_score:float|None=None
    fusion_rank:int|None=None
    reranker_score:float|None=None
    final_rank:int|None=None

    def as_chunk(self)->dict:
        return {**self.metadata,"chunk_id":self.chunk_id,"document_id":self.document_id,"text":self.content,
            "score":self.reranker_score if self.reranker_score is not None else (self.fusion_score if self.fusion_score is not None else (self.vector_score or self.keyword_score or 0)),
            "vector_score":self.vector_score,"keyword_score":self.keyword_score,"vector_rank":self.vector_rank,
            "keyword_rank":self.keyword_rank,"fusion_score":self.fusion_score,"fusion_rank":self.fusion_rank,
            "reranker_score":self.reranker_score,"final_rank":self.final_rank}

class RetrievalResult(BaseModel):
    candidates:list[RetrievalCandidate]
    strategy:Literal["VECTOR_ONLY","KEYWORD_ONLY","HYBRID"]
    vector_failed:bool=False
    keyword_failed:bool=False
    fallback_used:bool=False
    vector_count:int=0
    keyword_count:int=0
    vector_latency_ms:float|None=None
    keyword_latency_ms:float|None=None
