import re
from app.query_transform.schemas import QueryStrategy

class QueryRouter:
    """Conservative, deterministic router; provider-neutral LLM routing can replace it."""
    def route(self,query:str,history:list[dict]|None=None)->tuple[QueryStrategy,str]:
        value=query.strip().lower()
        if history and re.search(r"\b(it|that|this|they|those|the policy)\b",value): return QueryStrategy.REWRITE,"conversation-dependent reference"
        if re.search(r"\b(compare|versus| vs\.? |difference between)\b",value) or value.count(" and ")>=2: return QueryStrategy.DECOMPOSE,"multiple related intents"
        if re.search(r"\b(or|different ways|options|alternatives)\b",value): return QueryStrategy.MULTI_QUERY,"broader recall requested"
        if len(value.split())>=14 and re.search(r"\b(how does|support|approach)\b",value): return QueryStrategy.HYDE,"abstract semantic request"
        return QueryStrategy.DIRECT,"specific standalone query"
