from enum import StrEnum
from pydantic import BaseModel,Field

class QueryStrategy(StrEnum):
    DIRECT="DIRECT";REWRITE="REWRITE";MULTI_QUERY="MULTI_QUERY";HYDE="HYDE";DECOMPOSE="DECOMPOSE"

class QueryListOutput(BaseModel): queries:list[str]=Field(min_length=1)
class RewriteOutput(BaseModel): query:str=Field(min_length=1)
class HyDEOutput(BaseModel): hypothetical_document:str=Field(min_length=1)

class QueryTransformResult(BaseModel):
    original_query:str
    strategy:QueryStrategy=QueryStrategy.DIRECT
    queries:list[str]=Field(default_factory=list)
    rewritten_query:str|None=None
    hypothetical_document:str|None=None
    sub_queries:list[str]=Field(default_factory=list)
    router_reason:str|None=None
    latency_ms:float=0
    transformation_failed:bool=False
    fallback_strategy:QueryStrategy|None=None
