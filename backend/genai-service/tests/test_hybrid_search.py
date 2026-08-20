import pytest
from types import SimpleNamespace
from pydantic import ValidationError
from app.filtering.schemas import RetrievalFilter,UserSearchFilters
from app.filtering.service import MetadataFilterService
from app.retrieval.keyword.bm25 import BM25KeywordSearch
from app.retrieval.schemas import RetrievalCandidate
from app.retrieval.fusion.rrf import ReciprocalRankFusion
from app.retrieval.service import HybridRetrievalService,RetrievalUnavailableError

class NullObs:
    class Span:
        def __enter__(self): return self
        def __exit__(self,*args): pass
        def set(self,**kwargs): pass
    def span(self,*args,**kwargs): return self.Span()

@pytest.mark.asyncio
async def test_bm25_exact_rare_term_and_security_lifecycle():
    index=BM25KeywordSearch()
    index.index_document("d1",[{"chunk_id":"a","text":"leave leave policy"},{"chunk_id":"b","text":"remote work policy"}],owner_user_id="u1")
    index.index_document("d2",[{"chunk_id":"secret","text":"leave confidential"}],owner_user_id="u2")
    found=await index.search("leave",RetrievalFilter(owner_user_id="u1"),10)
    assert [x.chunk_id for x in found]==["a"]
    index.index_document("d1",[{"chunk_id":"new","text":"sabbatical"}],owner_user_id="u1")
    assert not await index.search("leave",RetrievalFilter(owner_user_id="u1"),10)
    index.delete_document("d1")
    assert not await index.search("sabbatical",RetrievalFilter(owner_user_id="u1"),10)

def test_rrf_deduplicates_and_preserves_ranks():
    v=[RetrievalCandidate(chunk_id="a",vector_rank=1),RetrievalCandidate(chunk_id="b",vector_rank=2)]
    k=[RetrievalCandidate(chunk_id="b",keyword_rank=1),RetrievalCandidate(chunk_id="a",keyword_rank=2)]
    result=ReciprocalRankFusion(60).fuse(v,k,limit=2)
    assert {x.chunk_id for x in result}=={"a","b"}
    assert all(x.vector_rank and x.keyword_rank and x.fusion_rank for x in result)

def test_client_cannot_supply_security_scope():
    with pytest.raises(ValidationError): UserSearchFilters.model_validate({"organization_id":"other"})
    built=MetadataFilterService(NullObs()).build(owner_user_id="trusted",user_filters=UserSearchFilters(document_id="d"))
    assert built.owner_user_id=="trusted" and built.document_id=="d"

class Provider:
    def __init__(self,result=None,error=None): self.result=result or [];self.error=error
    async def search(self,*args):
        if self.error: raise self.error
        return self.result

def settings(**overrides):
    values=dict(retrieval_strategy="HYBRID",rrf_k=60,retrieval_provider_timeout_seconds=1,
                retrieval_allow_partial_failure=True)
    values.update(overrides);return SimpleNamespace(**values)

@pytest.mark.asyncio
async def test_hybrid_partial_failure_falls_back():
    keyword=[RetrievalCandidate(chunk_id="k",keyword_rank=1)]
    service=HybridRetrievalService(Provider(error=RuntimeError()),Provider(keyword),settings(),NullObs())
    result=await service.retrieve("q",RetrievalFilter(owner_user_id="u"),5)
    assert result.vector_failed and result.candidates[0].chunk_id=="k"

@pytest.mark.asyncio
async def test_hybrid_both_fail_controlled_error():
    service=HybridRetrievalService(Provider(error=RuntimeError()),Provider(error=RuntimeError()),settings(),NullObs())
    with pytest.raises(RetrievalUnavailableError): await service.retrieve("q",RetrievalFilter(owner_user_id="u"),5)
