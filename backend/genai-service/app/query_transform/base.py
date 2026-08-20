from typing import Protocol
from app.query_transform.schemas import QueryTransformResult
class QueryTransformer(Protocol):
    async def transform(self,query:str,history:list[dict]|None=None)->QueryTransformResult: ...
