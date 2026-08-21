"""RAG orchestration. Its only model dependency is LLMService."""
import asyncio,time
from collections.abc import AsyncIterator
from app.embeddings.service import EmbeddingService
from app.llm.service import LLMService
from app.rag.context_builder import ContextBuilder
from app.rag.prompt_builder import PromptBuilder
from app.rag.schemas import RAGResult, SourceChunk
from app.retrieval.retriever import VectorRetriever, get_retriever
from app.observability import get_observability
from app.filtering.service import MetadataFilterService
from app.retrieval.service import HybridRetrievalService
from app.reranking.service import RerankingService
from app.core.config import get_settings
from app.query_transform import QueryTransformationService
from app.retrieval.fusion import ReciprocalRankFusion
from app.pipeline_trace import get_pipeline_trace

class RAGService:
    def __init__(self, embedding_service=None, retrieval_service: VectorRetriever | None=None,
                 llm_service: LLMService | None=None, context_builder=None, prompt_builder=None, observability=None,
                 hybrid_retrieval=None, filter_service=None, reranking_service=None,query_transformer=None):
        self._legacy_retrieval = embedding_service is not None or retrieval_service is not None
        self.embedding_service = embedding_service or (EmbeddingService() if self._legacy_retrieval else None)
        self.retrieval_service = retrieval_service or (get_retriever() if self._legacy_retrieval else None)
        self.llm_service = llm_service or LLMService()
        self.context_builder = context_builder or ContextBuilder()
        self.prompt_builder = prompt_builder or PromptBuilder()
        self.observability = observability or get_observability()
        self.hybrid_retrieval = hybrid_retrieval or (None if self._legacy_retrieval else HybridRetrievalService())
        self.filter_service = filter_service or MetadataFilterService(self.observability)
        self.reranking_service = reranking_service or RerankingService(observability=self.observability)
        self.settings = get_settings()
        self.query_transformer=query_transformer or QueryTransformationService(observability=self.observability)

    async def _retrieve(self, question, top_k, document_id, owner_id, filters=None,history=None):
        started=time.perf_counter()
        with self.observability.span("retrieval",attributes={"top_k":top_k,"filter.present":bool(document_id)}) as span:
            try:
                if self._legacy_retrieval:
                    vector = await self.embedding_service.embed_query(question)
                    chunks = await self.retrieval_service.retrieve(vector, top_k=top_k, document_id=document_id, owner_id=owner_id)
                else:
                    secured=self.filter_service.build(owner_user_id=owner_id,user_filters=filters,forced_document_id=document_id)
                    trace=get_pipeline_trace()
                    if trace:trace.add("SECURITY_FILTER",output_summary={"mandatory_owner_filter":True,
                        "organization_filter":bool(secured.organization_id),"document_filter":bool(secured.document_id),
                        "optional_filter_count":len(secured.category)+len(secured.tags)+len(secured.document_type)+int(bool(secured.created_from or secured.created_to))})
                    transformed=await self.query_transformer.transform(question,history)
                    if trace:trace.add("QUERY_TRANSFORMATION",duration_ms=transformed.latency_ms,
                        output_summary={"strategy":transformed.strategy.value,"query_count":len(transformed.queries),
                            "failed":transformed.transformation_failed,"fallback_strategy":transformed.fallback_strategy.value if transformed.fallback_strategy else None},
                        debug_data={"rewritten_query":transformed.rewritten_query,"queries":transformed.queries,
                            "sub_queries":transformed.sub_queries,"hypothetical_document_preview":(transformed.hypothetical_document or "")[:500] or None})
                    # All generated queries reuse exactly the same trusted filter. HyDE text is
                    # retrieval-only and never enters context, persistence, citations, or the final prompt.
                    results=await asyncio.gather(*[self.hybrid_retrieval.retrieve(q,secured,max(self.settings.retrieval_top_n,top_k)) for q in transformed.queries])
                    if trace:
                        trace.add("VECTOR_SEARCH",status="FAILED" if all(r.vector_failed for r in results) else "SUCCESS",
                            output_summary={"enabled":self.settings.retrieval_strategy.upper()!="KEYWORD_ONLY","candidate_count":sum(r.vector_count for r in results),
                                "provider":"pinecone","collection":self.settings.pinecone_index,"latency_ms":sum(r.vector_latency_ms or 0 for r in results),
                                "filters_applied":True})
                        trace.add("KEYWORD_SEARCH",status="FAILED" if all(r.keyword_failed for r in results) else "SUCCESS",
                            output_summary={"enabled":self.settings.retrieval_strategy.upper()!="VECTOR_ONLY","candidate_count":sum(r.keyword_count for r in results),
                                "provider":"in_memory_bm25","latency_ms":sum(r.keyword_latency_ms or 0 for r in results),"filters_applied":True})
                    lists=[result.candidates for result in results]
                    candidates=lists[0] if len(lists)==1 else ReciprocalRankFusion(self.settings.rrf_k).fuse(*lists,limit=max(self.settings.retrieval_top_n,top_k))
                    if trace:
                        trace.add("RRF_FUSION",output_summary={"enabled":self.settings.retrieval_strategy.upper()=="HYBRID" or len(lists)>1,
                            "rrf_k":self.settings.rrf_k,"output_count":len(candidates)})
                        trace.add("TOP_N",output_summary={"top_n":len(candidates),"candidates":[{
                            "chunk_id":c.chunk_id,"document_id":c.document_id,"filename":c.metadata.get("filename"),
                            "chunk_index":c.metadata.get("chunk_index"),"page_number":c.metadata.get("page_number"),
                            "vector_rank":c.vector_rank,"vector_score":c.vector_score,"keyword_rank":c.keyword_rank,
                            "keyword_score":c.keyword_score,"fusion_rank":c.fusion_rank,"fusion_score":c.fusion_score,
                            "preview":c.content[:180]} for c in candidates]})
                    raw=[candidate.as_chunk() for candidate in candidates]
                    reranked=await self.reranking_service.rerank(question,raw,top_k)
                    if trace:trace.add("RERANKING",output_summary={"enabled":self.reranking_service.enabled,"provider":reranked.provider,
                        "failed":reranked.failed,"fallback_to_retrieval_order":reranked.fallback_to_vector_ranking,
                        "before":[{"chunk_id":c.get("chunk_id"),"rank":i+1,"score":c.get("score")} for i,c in enumerate(raw)],
                        "after":[{"chunk_id":c.chunk_id,"final_rank":c.final_rank,"reranker_score":c.reranker_score} for c in reranked.candidates]})
                    chunks=[]
                    for item in reranked.candidates:
                        chunk=dict(item.data);chunk["reranker_score"]=item.reranker_score;chunk["final_rank"]=item.final_rank
                        if item.reranker_score is not None: chunk["score"]=item.reranker_score
                        chunks.append(chunk)
                    if trace:trace.add("TOP_K",output_summary={"top_k":len(chunks),"chunks":[{"chunk_id":c.get("chunk_id"),
                        "document_id":c.get("document_id"),"chunk_index":c.get("chunk_index"),"filename":c.get("filename"),
                        "score":c.get("score"),"selected":True,"preview":c.get("text","")[:180]} for c in chunks]})
                scores=[float(chunk.get("score",0)) for chunk in chunks]
                span.set(result_count=len(chunks),top_score=max(scores,default=None),retrieval_scores=scores[:20],vector_store="pinecone")
                return chunks
            finally:
                self.observability.observe("retrieval_latency",time.perf_counter()-started,operation="retrieval")

    def _context(self,chunks):
        started=time.perf_counter()
        with self.observability.span("context.build",attributes={"chunk_count":len(chunks)}) as span:
            context=self.context_builder.build(chunks)
            token_counts=[chunk.get("token_count") for chunk in chunks if isinstance(chunk.get("token_count"),int)]
            span.set(context_character_count=len(context),context_token_count=sum(token_counts) if token_counts else None)
            trace=get_pipeline_trace()
            if trace:trace.add("CONTEXT_BUILDING",duration_ms=(time.perf_counter()-started)*1000,output_summary={"chunk_count":len(chunks),
                "character_count":len(context),"token_count":sum(token_counts) if token_counts else None,
                "documents":list(dict.fromkeys(c.get("filename","unknown") for c in chunks))})
            return context

    def _query_prompt(self,question,chunks):
        context=self._context(chunks)
        with self.observability.span("prompt.build",attributes={"prompt.name":"grounded_rag","prompt.version":"1",
                "context_character_count":len(context),"message_count":2}):
            return self.prompt_builder.build_query(question,context)

    def _chat_prompt(self,messages,chunks):
        context=self._context(chunks)
        with self.observability.span("prompt.build",attributes={"prompt.name":"grounded_rag_chat","prompt.version":"1",
                "context_character_count":len(context),"message_count":len(messages)+1}):
            return self.prompt_builder.build_chat(messages,context)

    @staticmethod
    def sources(chunks): return [SourceChunk.model_validate(c) for c in chunks]

    async def query(self, question, *, top_k=5, document_id=None, owner_id, filters=None):
        started=time.perf_counter(); self.observability.count("rag_requests_total",1,operation="query")
        with self.observability.span("rag.query",attributes={"top_k":top_k,"rag.operation":"query"},
                content={"input":question}) as span:
            try:
                chunks=await self._retrieve(question,top_k,document_id,owner_id,filters)
                result=await self.llm_service.generate(self._query_prompt(question,chunks),task="rag")
                trace=get_pipeline_trace()
                if trace:trace.add("LLM_GENERATION",duration_ms=(result.latency_seconds or 0)*1000,output_summary={"model":result.model,
                    "provider":getattr(self.llm_service.provider,"name","unknown"),"input_tokens":result.usage.input_tokens if result.usage else None,
                    "output_tokens":result.usage.output_tokens if result.usage else None,"total_tokens":result.usage.total_tokens if result.usage else None,
                    "estimated_cost":result.estimated_cost})
                span.set(model=result.model,provider=getattr(self.llm_service.provider,"name","unknown"),
                    retrieval_result_count=len(chunks),fallback_used=result.fallback_used,retry_count=result.retry_count)
                return RAGResult(answer=result.content,sources=self.sources(chunks),model=result.model,usage=result.usage,
                    latency=result.latency_seconds,estimated_cost=result.estimated_cost,retry_count=result.retry_count,fallback_used=result.fallback_used)
            except Exception:
                self.observability.count("rag_errors_total",1,operation="query"); raise
            finally:
                self.observability.observe("rag_latency",time.perf_counter()-started,operation="query")

    async def chat(self, messages, *, top_k=5, document_id=None, owner_id, filters=None):
        question = next((m["content"] for m in reversed(messages) if m["role"] == "user"), None)
        if not question: return RAGResult(answer="No user message found.", sources=[], model="")
        started=time.perf_counter(); self.observability.count("rag_requests_total",1,operation="chat")
        with self.observability.span("rag.query",attributes={"top_k":top_k,"rag.operation":"chat"}) as span:
            try:
                chunks=await self._retrieve(question,top_k,document_id,owner_id,filters,history=messages[:-1])
                result=await self.llm_service.generate(self._chat_prompt(messages,chunks),task="rag-chat")
                span.set(model=result.model,retrieval_result_count=len(chunks),fallback_used=result.fallback_used,retry_count=result.retry_count)
                return RAGResult(answer=result.content,sources=self.sources(chunks),model=result.model,usage=result.usage,
                    latency=result.latency_seconds,estimated_cost=result.estimated_cost,retry_count=result.retry_count,fallback_used=result.fallback_used)
            except Exception:
                self.observability.count("rag_errors_total",1,operation="chat"); raise
            finally:self.observability.observe("rag_latency",time.perf_counter()-started,operation="chat")

    async def stream_query(self, question, *, top_k=5, document_id=None, owner_id, filters=None) -> AsyncIterator[tuple[str, object]]:
        started=time.perf_counter();self.observability.count("rag_requests_total",1,operation="stream_query")
        with self.observability.span("rag.query",attributes={"top_k":top_k,"rag.operation":"stream_query"}) as span:
            try:
                chunks=await self._retrieve(question,top_k,document_id,owner_id,filters);final=None
                async for chunk in self.llm_service.generate_stream(self._query_prompt(question,chunks),task="rag"):
                    if chunk.content:yield "token",chunk
                    if chunk.usage or chunk.latency_seconds is not None:final=chunk;yield "usage",chunk
                span.set(model=final.model if final else None,retrieval_result_count=len(chunks),
                    fallback_used=final.fallback_used if final else False,retry_count=final.retry_count if final else 0)
                yield "complete",self.sources(chunks)
            except Exception:self.observability.count("rag_errors_total",1,operation="stream_query");raise
            finally:self.observability.observe("rag_latency",time.perf_counter()-started,operation="stream_query")

    async def stream_chat(self, messages, *, top_k=5, document_id=None, owner_id, filters=None) -> AsyncIterator[tuple[str, object]]:
        question = next((m["content"] for m in reversed(messages) if m["role"] == "user"), None)
        if not question: raise ValueError("A user message is required")
        started=time.perf_counter();self.observability.count("rag_requests_total",1,operation="stream_chat")
        with self.observability.span("rag.query",attributes={"top_k":top_k,"rag.operation":"stream_chat"}) as span:
            try:
                chunks=await self._retrieve(question,top_k,document_id,owner_id,filters,history=messages[:-1]);final=None
                async for chunk in self.llm_service.generate_stream(self._chat_prompt(messages,chunks),task="rag-chat"):
                    if chunk.content:yield "token",chunk
                    if chunk.usage or chunk.latency_seconds is not None:final=chunk;yield "usage",chunk
                span.set(model=final.model if final else None,retrieval_result_count=len(chunks),
                    fallback_used=final.fallback_used if final else False,retry_count=final.retry_count if final else 0)
                yield "complete",self.sources(chunks)
            except Exception:self.observability.count("rag_errors_total",1,operation="stream_chat");raise
            finally:self.observability.observe("rag_latency",time.perf_counter()-started,operation="stream_chat")
