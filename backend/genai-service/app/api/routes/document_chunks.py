"""Owned, paginated read API and internal reprocessing for document chunks."""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import CurrentUser, get_current_user
from app.chunking.repository import ChunkRepository
from app.chunking.schemas import ChunkPage, ChunkResponse, ChunkingConfig, DocumentMetadataResponse
from app.chunking.service import ChunkingService
from app.chunking.strategies.fixed_size import FixedSizeChunkingStrategy
from app.chunking.tokenizers import TiktokenTokenizer
from app.core.config import get_settings
from app.core.database import get_db

router = APIRouter()


def _service(session: AsyncSession) -> ChunkingService:
    settings = get_settings()
    return ChunkingService(session, FixedSizeChunkingStrategy(TiktokenTokenizer(settings.tokenizer_encoding)), ChunkingConfig(chunk_size=settings.chunk_size, chunk_overlap=settings.chunk_overlap))


@router.get("/{document_id}/details", response_model=DocumentMetadataResponse)
async def get_document_details(document_id: str, user: CurrentUser = Depends(get_current_user), session: AsyncSession = Depends(get_db)):
    document = await ChunkRepository(session).get_owned_document(document_id, user.userId)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found.")
    return DocumentMetadataResponse(document_id=document.id, filename=document.filename, content_type=document.content_type, file_size=document.file_size, status=document.status, processing_error=document.processing_error, embedding_status=document.embedding_status, embedding_model=document.embedding_model, embedding_dimensions=document.embedding_dimensions, embedding_error=document.embedding_error, vector_status=document.vector_status, vector_index=document.vector_index, vector_error=document.vector_error, created_at=document.created_at)


@router.get("/{document_id}/chunks", response_model=ChunkPage)
async def get_document_chunks(
    document_id: str,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user: CurrentUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
):
    repository = ChunkRepository(session)
    document = await repository.get_owned_document(document_id, user.userId)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found.")
    chunks, total, average = await repository.page(document_id, page, page_size)
    settings = get_settings()
    return ChunkPage(items=[ChunkResponse(chunk_id=c.chunk_id, chunk_index=c.chunk_index, text=c.text, token_count=c.token_count, start_offset=c.start_offset, end_offset=c.end_offset, metadata=c.chunk_metadata, created_at=c.created_at) for c in chunks], page=page, page_size=page_size, total=total, average_tokens=average, chunk_size=settings.chunk_size, chunk_overlap=settings.chunk_overlap)


@router.post("/{document_id}/reprocess", response_model=ChunkPage)
async def reprocess_document(document_id: str, user: CurrentUser = Depends(get_current_user), session: AsyncSession = Depends(get_db)):
    service = _service(session)
    chunks = await service.reprocess_document(document_id, user.userId)
    if chunks is None:
        raise HTTPException(status_code=404, detail="Document not found.")
    settings = get_settings()
    average = sum(c.token_count for c in chunks) / len(chunks) if chunks else 0
    return ChunkPage(items=[ChunkResponse(chunk_id=c.chunk_id, chunk_index=c.chunk_index, text=c.text, token_count=c.token_count, start_offset=c.start_offset, end_offset=c.end_offset, metadata=c.chunk_metadata, created_at=c.created_at) for c in chunks[:20]], page=1, page_size=20, total=len(chunks), average_tokens=average, chunk_size=settings.chunk_size, chunk_overlap=settings.chunk_overlap)
