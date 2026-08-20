"""Authenticated internal/debug embedding endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import CurrentUser, get_current_user
from app.chunking.repository import ChunkRepository
from app.core.database import get_db
from app.embeddings.exceptions import (
    EmbeddingAuthenticationError,
    EmbeddingDimensionError,
    EmbeddingError,
    EmbeddingInputError,
    EmbeddingRequestError,
    EmbeddingResponseError,
)
from app.embeddings.models import BatchEmbeddingResult, EmbeddingResult
from app.embeddings.schemas import (
    BatchEmbeddingResponse,
    DocumentEmbeddingResponse,
    EmbedBatchRequest,
    EmbedTextRequest,
    EmbeddingResponse,
    EmbeddingUsageResponse,
)
from app.embeddings.service import EmbeddingService
from app.vector_store.exceptions import VectorStoreError
from app.vector_store.service import get_vector_store_service

router = APIRouter()


def get_embedding_service() -> EmbeddingService:
    try:
        return EmbeddingService()
    except EmbeddingError as exc:
        raise _translate_error(exc) from exc


def _usage(result: EmbeddingResult | BatchEmbeddingResult):
    if result.usage is None:
        return None
    return EmbeddingUsageResponse(
        prompt_tokens=result.usage.prompt_tokens,
        total_tokens=result.usage.total_tokens,
    )


def _translate_error(exc: EmbeddingError) -> HTTPException:
    if isinstance(exc, EmbeddingInputError):
        return HTTPException(status_code=422, detail=str(exc))
    if isinstance(exc, EmbeddingAuthenticationError):
        return HTTPException(status_code=503, detail="Embedding service is not configured correctly.")
    if isinstance(exc, (EmbeddingRequestError, EmbeddingDimensionError, EmbeddingResponseError)):
        return HTTPException(status_code=502, detail="Embedding provider returned an invalid response.")
    return HTTPException(status_code=503, detail="Embedding service is temporarily unavailable.")


@router.post("", response_model=EmbeddingResponse, include_in_schema=False)
async def embed_text(
    request: EmbedTextRequest,
    _: CurrentUser = Depends(get_current_user),
    service: EmbeddingService = Depends(get_embedding_service),
):
    """Internal diagnostic endpoint; raw vectors are not used by the normal UI."""
    try:
        result = await service.embed_text(request.text)
    except EmbeddingError as exc:
        raise _translate_error(exc) from exc
    return EmbeddingResponse(
        model=result.model,
        dimensions=result.dimensions,
        vector=result.vector,
        usage=_usage(result),
    )


@router.post("/batch", response_model=BatchEmbeddingResponse, include_in_schema=False)
async def embed_batch(
    request: EmbedBatchRequest,
    _: CurrentUser = Depends(get_current_user),
    service: EmbeddingService = Depends(get_embedding_service),
):
    try:
        result = await service.embed_batch(request.texts)
    except EmbeddingError as exc:
        raise _translate_error(exc) from exc
    return BatchEmbeddingResponse(
        model=result.model,
        dimensions=result.dimensions,
        embeddings=[item.vector for item in result.embeddings],
        usage=_usage(result),
    )


@router.post("/documents/{document_id}", response_model=DocumentEmbeddingResponse, include_in_schema=False)
async def embed_document_chunks(
    document_id: str,
    user: CurrentUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
    service: EmbeddingService = Depends(get_embedding_service),
):
    repository = ChunkRepository(session)
    document = await repository.get_owned_document(document_id, user.userId)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found.")
    chunks = await repository.list_for_document(document_id)
    if not chunks:
        raise HTTPException(status_code=409, detail="Document has no chunks to embed.")
    document.embedding_status = "EMBEDDING"
    await session.commit()
    try:
        result = await service.embed_chunks(chunks)
    except EmbeddingError as exc:
        document.embedding_status = "FAILED"
        document.embedding_error = "Embedding generation failed."
        await session.commit()
        raise _translate_error(exc) from exc
    document.embedding_status = "READY"
    document.embedding_model = result.model
    document.embedding_dimensions = result.dimensions
    document.embedding_error = None
    await session.commit()
    document.vector_status = "STORING"
    await session.commit()
    try:
        vector_service = get_vector_store_service()
        vectors_stored = await vector_service.store_document_chunks(
            document_id=document.id,
            owner_id=document.owner_id,
            filename=document.filename,
            content_type=document.content_type,
            chunks=chunks,
            embeddings=result,
        )
    except VectorStoreError as exc:
        document.vector_status = "FAILED"
        document.vector_error = "Vector storage failed."
        await session.commit()
        raise HTTPException(status_code=503, detail="Vector storage is temporarily unavailable.") from exc
    document.vector_status = "READY"
    document.vector_index = vector_service.config.index_name
    document.vector_error = None
    await session.commit()
    from app.retrieval.keyword import get_keyword_index
    get_keyword_index().index_document(document.id,[{"chunk_id":c.chunk_id,"chunk_index":c.chunk_index,
        "text":c.text,"metadata":{**c.chunk_metadata,"content_type":document.content_type,
        "document_version":1,"visibility":"private"}} for c in chunks],owner_user_id=document.owner_id,
        document_metadata={"filename":document.filename,"content_type":document.content_type})
    return DocumentEmbeddingResponse(
        document_id=document_id,
        chunk_count=len(result.embeddings),
        model=result.model,
        dimensions=result.dimensions,
        status="READY",
        vectors_stored=vectors_stored,
        usage=_usage(result),
    )
