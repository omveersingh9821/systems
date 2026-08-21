"""Authenticated RAG response and SSE endpoints."""
from typing import Optional
from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from app.api.deps import CurrentUser, get_current_user
from app.conversations.repository import get_conversation_repository
from app.llm.exceptions import LLMError
from app.llm.streaming import SSEStreamService
from app.rag.schemas import RAGResult, SourceChunk
from app.rag.service import RAGService
from app.observability.context import get_request_id
from app.conversations.exceptions import ConversationStoreUnavailable
from app.filtering.schemas import UserSearchFilters
import structlog

router = APIRouter()
log = structlog.get_logger()

class RAGQuery(BaseModel):
    question: str = Field(min_length=1, max_length=10000)
    top_k: int = Field(default=5, ge=1, le=20)
    document_id: Optional[str] = None
    filters: UserSearchFilters | None = None

class ChatMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    messages: list[ChatMessage]
    top_k: int = Field(default=5, ge=1, le=20)
    document_id: Optional[str] = None
    conversation_id: Optional[str] = None
    filters: UserSearchFilters | None = None

class RAGResponse(BaseModel):
    answer: str
    sources: list[SourceChunk]
    model: str
    input_tokens: int | None = None
    output_tokens: int | None = None
    total_tokens: int | None = None
    latency: float | None = None
    estimated_cost: float | None = None
    retry_count: int = 0
    fallback_used: bool = False
    conversation_id: Optional[str] = None
    request_id: Optional[str] = None

def response(result: RAGResult, conversation_id=None):
    usage = result.usage
    return RAGResponse(answer=result.answer, sources=result.sources, model=result.model,
        input_tokens=usage.input_tokens if usage else None, output_tokens=usage.output_tokens if usage else None,
        total_tokens=usage.total_tokens if usage else None, latency=result.latency, estimated_cost=result.estimated_cost,
        retry_count=result.retry_count, fallback_used=result.fallback_used, conversation_id=conversation_id,
        request_id=get_request_id())

@router.post("/query", response_model=RAGResponse)
async def rag_query(body: RAGQuery, user: CurrentUser = Depends(get_current_user)):
    kwargs={"top_k":body.top_k,"document_id":body.document_id,"owner_id":user.userId}
    if body.filters is not None: kwargs["filters"]=body.filters
    return response(await RAGService().query(body.question, **kwargs))

@router.post("/chat", response_model=RAGResponse)
async def rag_chat(body: ChatRequest, user: CurrentUser = Depends(get_current_user)):
    messages = [m.model_dump() for m in body.messages]
    kwargs={"top_k":body.top_k,"document_id":body.document_id,"owner_id":user.userId}
    if body.filters is not None: kwargs["filters"]=body.filters
    result = await RAGService().chat(messages, **kwargs)
    conversation_id = body.conversation_id
    last_user = next((m.content for m in reversed(body.messages) if m.role == "user"), None)
    if last_user:
        try:conversation_id = await get_conversation_repository().append_exchange(owner_id=user.userId,
            user_content=last_user, assistant_content=result.answer, sources=[s.model_dump() for s in result.sources],
            model=result.model, conversation_id=body.conversation_id)
        except ConversationStoreUnavailable:log.warning("conversation.persistence_unavailable")
    return response(result, conversation_id)

@router.post("/query/stream")
async def rag_query_stream(body: RAGQuery, user: CurrentUser = Depends(get_current_user)):
    request_id=get_request_id()
    async def events():
        model = None; usage = None; metadata = {}
        try:
            async for kind, value in RAGService().stream_query(body.question, top_k=body.top_k, document_id=body.document_id, owner_id=user.userId, filters=body.filters):
                if kind == "token":
                    model = value.model or model
                    yield SSEStreamService.event("token", content=value.content)
                elif kind == "usage":
                    usage = value.usage
                    metadata = {"latency": value.latency_seconds, "estimated_cost": value.estimated_cost,
                        "retry_count": value.retry_count, "fallback_used": value.fallback_used}
                else:
                    yield SSEStreamService.event("complete", sources=[s.model_dump() for s in value], model=model,
                        input_tokens=usage.input_tokens if usage else None, output_tokens=usage.output_tokens if usage else None,
                        total_tokens=usage.total_tokens if usage else None, request_id=request_id, **metadata)
        except LLMError as exc:
            yield SSEStreamService.event("error", message=exc.public_message)
        except Exception as exc:
            log.error("rag.stream_failed", error_type=type(exc).__name__)
            yield SSEStreamService.event("error", message="The AI service is temporarily unavailable.")
    return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

@router.post("/chat/stream")
async def rag_chat_stream(body: ChatRequest, user: CurrentUser = Depends(get_current_user)):
    messages = [m.model_dump() for m in body.messages]
    last_user = next((m.content for m in reversed(body.messages) if m.role == "user"), None)
    request_id=get_request_id()
    async def events():
        model = None; usage = None; metadata = {}; answer = ""
        try:
            async for kind, value in RAGService().stream_chat(messages, top_k=body.top_k, document_id=body.document_id, owner_id=user.userId, filters=body.filters):
                if kind == "token":
                    answer += value.content; model = value.model or model
                    yield SSEStreamService.event("token", content=value.content)
                elif kind == "usage":
                    usage = value.usage
                    metadata = {"latency": value.latency_seconds, "estimated_cost": value.estimated_cost,
                        "retry_count": value.retry_count, "fallback_used": value.fallback_used}
                else:
                    conversation_id = body.conversation_id
                    if last_user:
                        try:conversation_id = await get_conversation_repository().append_exchange(owner_id=user.userId,
                            user_content=last_user, assistant_content=answer, sources=[s.model_dump() for s in value],
                            model=model or "", conversation_id=body.conversation_id)
                        except ConversationStoreUnavailable:log.warning("conversation.persistence_unavailable")
                    yield SSEStreamService.event("complete", sources=[s.model_dump() for s in value], model=model,
                        conversation_id=conversation_id, input_tokens=usage.input_tokens if usage else None,
                        output_tokens=usage.output_tokens if usage else None, total_tokens=usage.total_tokens if usage else None,
                        request_id=request_id, **metadata)
        except LLMError as exc:
            yield SSEStreamService.event("error", message=exc.public_message)
        except Exception as exc:
            log.error("rag.chat_stream_failed", error_type=type(exc).__name__)
            yield SSEStreamService.event("error", message="The AI service is temporarily unavailable.")
    return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
