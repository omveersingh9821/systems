from datetime import datetime,timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock,patch
import pytest
from app.api.deps import CurrentUser,EffectivePermissions
from app.api.routes.pipeline import _allowed_view,ingestion_trace,query_trace
from app.llm.schemas import TokenUsage
from app.pipeline_trace import PipelineTraceBuilder
from app.pipeline_trace.schemas import ExecutionStatus,ExecutionType,PipelineQueryRequest,TraceView
from app.rag.schemas import RAGResult,SourceChunk
from app.rag.service import RAGService
from app.llm.schemas import LLMResponse
from app.query_transform.schemas import QueryTransformResult
from app.retrieval.schemas import RetrievalCandidate,RetrievalResult
from app.reranking.schemas import RerankCandidate,RerankResult
from app.pipeline_trace import bind_pipeline_trace,reset_pipeline_trace

def permissions(*values,root=False):return EffectivePermissions(permissions=list(values),isRootUser=root)

def test_trace_status_order_and_user_redaction():
    trace=PipelineTraceBuilder(ExecutionType.QUERY,TraceView.USER_VIEW,original_query="q")
    trace.add("QUESTION",debug_data={"private":"value"});trace.add("TOP_N",output_summary={"top_n":10});result=trace.finish("answer")
    assert [step.type for step in result.steps]==["QUESTION","TOP_N"]
    assert result.status==ExecutionStatus.SUCCESS and result.steps[0].debug_data=={}

def test_debug_visibility_and_failed_pipeline():
    trace=PipelineTraceBuilder(ExecutionType.QUERY,TraceView.DEBUG_VIEW)
    trace.add("RERANKING",debug_data={"scores":[.9,.2]});result=trace.finish(failed=True)
    assert result.status==ExecutionStatus.FAILED and result.steps[0].debug_data["scores"]==[.9,.2]

def test_view_permissions_are_backend_enforced():
    assert _allowed_view(TraceView.USER_VIEW,permissions("genai:pipeline:view"))==TraceView.USER_VIEW
    from fastapi import HTTPException
    with pytest.raises(HTTPException):_allowed_view(TraceView.DEBUG_VIEW,permissions("genai:pipeline:view"))
    assert _allowed_view(TraceView.ADMIN_VIEW,permissions(root=True))==TraceView.ADMIN_VIEW

@pytest.mark.asyncio
async def test_real_query_endpoint_wraps_rag_result():
    rag=AsyncMock();rag.query.return_value=RAGResult(answer="18 days",sources=[SourceChunk(chunk_id="c1",document_id="d1",filename="leave.pdf",text="18 days",score=.9)],model="m",usage=TokenUsage(input_tokens=10,output_tokens=2))
    with patch("app.api.routes.pipeline.RAGService",return_value=rag):
        result=await query_trace(PipelineQueryRequest(question="How many days?"),CurrentUser(userId="u",email="e",name="n"),permissions("genai:pipeline:view"))
    assert result.final_answer=="18 days"
    assert [step.type for step in result.steps]==["QUESTION","FINAL_ANSWER"]
    rag.query.assert_awaited_once_with("How many days?",top_k=5,document_id=None,owner_id="u")

@pytest.mark.asyncio
async def test_ingestion_trace_uses_persisted_states_and_chunks():
    document=SimpleNamespace(id="d1",owner_id="u",filename="leave.pdf",content_type="application/pdf",file_size=100,
        created_at=datetime.now(timezone.utc),extracted_text="paid leave",status="PROCESSED",processing_error=None,
        embedding_status="READY",embedding_model="embed",embedding_dimensions=3,embedding_error=None,
        vector_status="READY",vector_index="documents",vector_error=None)
    chunk=SimpleNamespace(chunk_id="c1",chunk_index=0,token_count=2,start_offset=0,end_offset=10,chunk_metadata={"page_number":1},text="paid leave")
    repository=AsyncMock();repository.get_owned_document.return_value=document;repository.page.return_value=([chunk],1,2.0)
    with patch("app.api.routes.pipeline.ChunkRepository",return_value=repository):
        result=await ingestion_trace("d1",TraceView.USER_VIEW,CurrentUser(userId="u",email="e",name="n"),permissions("genai:pipeline:view"),AsyncMock())
    assert result.status==ExecutionStatus.SUCCESS
    assert [step.type for step in result.steps]==["DOCUMENT","TEXT_EXTRACTION","CHUNKING","EMBEDDING","VECTOR_STORE"]
    assert result.steps[2].output_summary["total_chunks"]==1

class FakeSpan:
    def __enter__(self):return self
    def __exit__(self,*_args):return None
    def set(self,**_kwargs):return None
class FakeObservability:
    def span(self,*_args,**_kwargs):return FakeSpan()
    def count(self,*_args,**_kwargs):return None
    def observe(self,*_args,**_kwargs):return None
class FakeHybrid:
    async def retrieve(self,_query,_filters,_limit):return RetrievalResult(strategy="VECTOR_ONLY",vector_count=1,
        candidates=[RetrievalCandidate(chunk_id="c1",document_id="d1",content="Employees receive 18 days.",
        metadata={"filename":"leave.pdf","chunk_index":11},vector_score=.91,vector_rank=1)])
class FakeTransformer:
    async def transform(self,query,_history):return QueryTransformResult(original_query=query,queries=[query])
class FakeReranker:
    enabled=True
    async def rerank(self,_query,chunks,_top_k):return RerankResult(provider="fake",candidates=[RerankCandidate(
        chunk_id="c1",text=chunks[0]["text"],vector_score=.91,reranker_score=.97,final_rank=1,data=chunks[0])])
class FakeLLM:
    provider=SimpleNamespace(name="fake")
    async def generate(self,*_args,**_kwargs):return LLMResponse(content="18 days",model="fake-model",usage=TokenUsage(input_tokens=20,output_tokens=2),latency_seconds=.01)

@pytest.mark.asyncio
async def test_query_trace_contains_real_top_n_rerank_top_k_and_llm_steps():
    builder=PipelineTraceBuilder(ExecutionType.QUERY,TraceView.DEBUG_VIEW,original_query="How many days?")
    token=bind_pipeline_trace(builder)
    try:
        service=RAGService(llm_service=FakeLLM(),observability=FakeObservability(),hybrid_retrieval=FakeHybrid(),
            query_transformer=FakeTransformer(),reranking_service=FakeReranker())
        result=await service.query("How many days?",owner_id="u",top_k=1)
    finally:reset_pipeline_trace(token)
    assert result.answer=="18 days"
    types=[step.type for step in builder.execution.steps]
    for required in ("QUERY_TRANSFORMATION","TOP_N","RERANKING","TOP_K","CONTEXT_BUILDING","LLM_GENERATION"):
        assert required in types
    reranking=next(step for step in builder.execution.steps if step.type=="RERANKING")
    assert reranking.output_summary["after"][0]["reranker_score"]==.97
    assert next(step for step in builder.execution.steps if step.type=="TOP_K").output_summary["top_k"]==1
