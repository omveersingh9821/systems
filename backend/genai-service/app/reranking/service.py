import time
from app.core.config import get_settings
from app.observability import get_observability
from app.reranking.factory import build_reranker
from app.reranking.schemas import RerankCandidate,RerankResult

class RerankingService:
    def __init__(self,provider=None,settings=None,observability=None):
        self.settings=settings or get_settings();self.enabled=self.settings.reranker_enabled
        self.provider=provider or (build_reranker(self.settings) if self.enabled else None);self.observability=observability or get_observability()
    async def rerank(self,query:str,chunks:list[dict],top_k:int)->RerankResult:
        candidates=[RerankCandidate(chunk_id=c.get("chunk_id",""),text=c.get("text",c.get("content","")),
            vector_score=float(c.get("vector_score",c.get("score",0))),data=c) for c in chunks]
        if not self.enabled:
            final=[item.model_copy(update={"final_rank":rank}) for rank,item in enumerate(candidates[:top_k],1)]
            return RerankResult(candidates=final,provider="disabled")
        started=time.perf_counter()
        with self.observability.span("reranking",attributes={"reranker.provider":self.provider.name,"candidates_in":len(candidates),"top_k":top_k}) as span:
            try:
                final=await self.provider.rerank(query,candidates,top_k);span.set(candidates_out=len(final),latency=time.perf_counter()-started,reranker_failed=False)
                return RerankResult(candidates=final,provider=self.provider.name)
            except Exception:
                span.set(reranker_failed=True,fallback_to_vector_ranking=self.settings.reranker_fallback_to_vector)
                if not self.settings.reranker_fallback_to_vector:raise
                final=[item.model_copy(update={"final_rank":rank}) for rank,item in enumerate(candidates[:top_k],1)]
                return RerankResult(candidates=final,provider=self.provider.name,failed=True,fallback_to_vector_ranking=True)
