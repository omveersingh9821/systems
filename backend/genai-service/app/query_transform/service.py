import asyncio,time
from app.core.config import get_settings
from app.llm.service import LLMService
from app.observability import get_observability
from app.query_transform.router import QueryRouter
from app.query_transform.schemas import QueryStrategy,QueryTransformResult,RewriteOutput,QueryListOutput,HyDEOutput

SYSTEM="You prepare search queries only. Preserve intent, do not answer, invent facts, or add assumptions. Return valid JSON matching the requested schema."

class ConversationContextSelector:
    def __init__(self,settings):self.settings=settings
    def select(self,history):
        selected=(history or [])[-self.settings.transformation_history_max_messages:];out=[];size=0
        for item in reversed(selected):
            content=str(item.get("content",""));
            if size+len(content)>self.settings.transformation_history_max_characters:break
            out.append({"role":item.get("role","user"),"content":content});size+=len(content)
        return list(reversed(out))

class QueryTransformationService:
    def __init__(self,llm=None,router=None,settings=None,observability=None):
        self.settings=settings or get_settings();self.llm=llm or LLMService();self.router=router or QueryRouter()
        self.observability=observability or get_observability();self.history=ConversationContextSelector(self.settings)
    @staticmethod
    def _dedupe(values,limit):
        seen=set();result=[]
        for value in values:
            clean=" ".join(value.split());key=clean.casefold()
            if clean and key not in seen:seen.add(key);result.append(clean)
        return result[:limit]
    async def _structured(self,prompt,schema):
        return await self.llm.generate_structured([{"role":"system","content":SYSTEM},{"role":"user","content":prompt}],schema)
    async def transform(self,query,history=None):
        started=time.perf_counter()
        if not self.settings.query_transformation_enabled:return QueryTransformResult(original_query=query,queries=[query])
        with self.observability.span("query_transform.router",attributes={"router.enabled":self.settings.query_router_enabled}) as router_span:
            strategy,reason=self.router.route(query,self.history.select(history)) if self.settings.query_router_enabled else (QueryStrategy.DIRECT,"router disabled")
            router_span.set(strategy=strategy.value)
        enabled={QueryStrategy.REWRITE:self.settings.query_rewrite_enabled,QueryStrategy.MULTI_QUERY:self.settings.multi_query_enabled,
                 QueryStrategy.HYDE:self.settings.hyde_enabled,QueryStrategy.DECOMPOSE:self.settings.decomposition_enabled}.get(strategy,True)
        if not enabled:strategy=QueryStrategy.DIRECT
        with self.observability.span("query_transform",attributes={"query_transform.strategy":strategy.value}) as span:
            try:
                async def work():
                    if strategy==QueryStrategy.DIRECT:return QueryTransformResult(original_query=query,strategy=strategy,queries=[query],router_reason=reason)
                    with self.observability.span(f"query_transform.{strategy.value.lower()}"):
                        if strategy==QueryStrategy.REWRITE:
                            history_text="\n".join(f'{m["role"]}: {m["content"]}' for m in self.history.select(history))
                            out=await self._structured(f'History:\n{history_text}\nCurrent: {query}\nReturn {{"query":"standalone search query"}}',RewriteOutput)
                            value=out.data["query"];return QueryTransformResult(original_query=query,strategy=strategy,queries=[value],rewritten_query=value,router_reason=reason)
                        if strategy==QueryStrategy.HYDE:
                            out=await self._structured(f'Write a short hypothetical relevant passage for retrieval only for: {query}\nReturn {{"hypothetical_document":"..."}}',HyDEOutput)
                            value=out.data["hypothetical_document"];return QueryTransformResult(original_query=query,strategy=strategy,queries=[value],hypothetical_document=value,router_reason=reason)
                        maximum=self.settings.multi_query_max if strategy==QueryStrategy.MULTI_QUERY else self.settings.decomposition_max_sub_queries
                        instruction="alternative search queries" if strategy==QueryStrategy.MULTI_QUERY else "atomic sub-questions"
                        out=await self._structured(f'Generate at most {maximum} {instruction} for: {query}\nReturn {{"queries":["..."]}}',QueryListOutput)
                        values=self._dedupe(([query]+out.data["queries"]) if strategy==QueryStrategy.MULTI_QUERY else out.data["queries"],maximum)
                        if not values: raise ValueError("Transformation returned no usable queries")
                        return QueryTransformResult(original_query=query,strategy=strategy,queries=values,sub_queries=values if strategy==QueryStrategy.DECOMPOSE else [],router_reason=reason)
                result=await asyncio.wait_for(work(),self.settings.transformation_timeout_ms/1000)
                result.latency_ms=(time.perf_counter()-started)*1000;span.set(generated_query_count=len(result.queries),fallback=False);return result
            except Exception:
                span.set(generated_query_count=1,fallback=True,transformation_failed=True)
                return QueryTransformResult(original_query=query,queries=[query],latency_ms=(time.perf_counter()-started)*1000,
                    transformation_failed=True,fallback_strategy=QueryStrategy.DIRECT)
