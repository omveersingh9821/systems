"""Configurable vector, keyword, and hybrid retrieval orchestration."""
import asyncio
import time
from app.core.config import get_settings
from app.observability import get_observability
from app.retrieval.fusion import ReciprocalRankFusion
from app.retrieval.keyword import get_keyword_index
from app.retrieval.schemas import RetrievalResult
from app.retrieval.vector import PineconeVectorSearch

class RetrievalUnavailableError(RuntimeError): pass

class HybridRetrievalService:
    def __init__(self, vector=None, keyword=None, settings=None, observability=None):
        self.settings=settings or get_settings()
        self.vector=vector or PineconeVectorSearch()
        self.keyword=keyword or get_keyword_index()
        self.observability=observability or get_observability()
        self.fusion=ReciprocalRankFusion(self.settings.rrf_k)

    async def _call(self, name, provider, query, filters, limit):
        started=time.perf_counter()
        with self.observability.span(f"{name}.search",attributes={"top_k":limit,"filter.present":True}) as span:
            results=await asyncio.wait_for(provider.search(query,filters,limit),self.settings.retrieval_provider_timeout_seconds)
            span.set(candidate_count=len(results),latency=time.perf_counter()-started)
            return results,(time.perf_counter()-started)*1000

    async def retrieve(self,query,filters,limit):
        strategy=self.settings.retrieval_strategy.upper()
        if strategy not in {"VECTOR_ONLY","KEYWORD_ONLY","HYBRID"}: raise ValueError("Invalid RETRIEVAL_STRATEGY")
        vector=[];keyword=[];failures=[];vector_ms=None;keyword_ms=None
        if strategy=="VECTOR_ONLY": vector,vector_ms=await self._call("vector",self.vector,query,filters,limit)
        elif strategy=="KEYWORD_ONLY": keyword,keyword_ms=await self._call("keyword",self.keyword,query,filters,limit)
        else:
            outcomes=await asyncio.gather(self._call("vector",self.vector,query,filters,limit),self._call("keyword",self.keyword,query,filters,limit),return_exceptions=True)
            for name,outcome in zip(("vector","keyword"),outcomes):
                if isinstance(outcome,Exception): failures.append(name)
                elif name=="vector": vector,vector_ms=outcome
                else: keyword,keyword_ms=outcome
            if failures and (len(failures)==2 or not self.settings.retrieval_allow_partial_failure):
                raise RetrievalUnavailableError("Search providers are temporarily unavailable")
        if strategy=="HYBRID":
            started=time.perf_counter()
            with self.observability.span("fusion.rrf",attributes={"fusion.strategy":"RRF","rrf.k":self.settings.rrf_k}) as span:
                candidates=self.fusion.fuse(vector,keyword,limit=limit);span.set(output_count=len(candidates),latency=time.perf_counter()-started)
        else: candidates=(vector or keyword)[:limit]
        return RetrievalResult(candidates=candidates,strategy=strategy,vector_failed="vector" in failures,keyword_failed="keyword" in failures,
            fallback_used=bool(failures),vector_count=len(vector),keyword_count=len(keyword),vector_latency_ms=vector_ms,keyword_latency_ms=keyword_ms)
