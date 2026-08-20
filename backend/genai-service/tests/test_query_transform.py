import asyncio
from types import SimpleNamespace
import pytest
from app.query_transform.router import QueryRouter
from app.query_transform.schemas import QueryStrategy
from app.query_transform.service import ConversationContextSelector,QueryTransformationService

def config(**values):
    base=dict(query_transformation_enabled=True,query_router_enabled=True,query_rewrite_enabled=True,
        multi_query_enabled=True,multi_query_max=3,hyde_enabled=True,decomposition_enabled=True,
        decomposition_max_sub_queries=4,transformation_timeout_ms=100,
        transformation_history_max_messages=2,transformation_history_max_characters=80)
    base.update(values);return SimpleNamespace(**base)

def test_router_selects_direct_rewrite_decompose_and_broad():
    router=QueryRouter()
    assert router.route("How many leave days?")[0]==QueryStrategy.DIRECT
    assert router.route("What about that policy?",[{"role":"user","content":"remote work"}])[0]==QueryStrategy.REWRITE
    assert router.route("Compare casual leave and sick leave and tell me which carries forward")[0]==QueryStrategy.DECOMPOSE
    assert router.route("Vacation or casual leave options")[0]==QueryStrategy.MULTI_QUERY

def test_history_is_recent_and_bounded():
    selected=ConversationContextSelector(config()).select([{"role":"user","content":"old"},{"role":"assistant","content":"recent"},{"role":"user","content":"latest"}])
    assert [x["content"] for x in selected]==["recent","latest"]

class FailingLLM:
    async def generate_structured(self,*args):raise RuntimeError("provider")

@pytest.mark.asyncio
async def test_failure_falls_back_to_original_query():
    service=QueryTransformationService(llm=FailingLLM(),settings=config())
    result=await service.transform("What about that policy?",[{"role":"user","content":"Remote work"}])
    assert result.transformation_failed and result.queries==["What about that policy?"]
    assert result.fallback_strategy==QueryStrategy.DIRECT

def test_deduplication_and_limit():
    assert QueryTransformationService._dedupe(["A", " a ", "B", "C"],2)==["A","B"]
