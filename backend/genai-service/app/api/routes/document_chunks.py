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

def _response(chunk, previous=None) -> ChunkResponse:
    overlap_start = chunk.start_offset if previous and previous.end_offset > chunk.start_offset else None
    overlap_end = min(previous.end_offset, chunk.end_offset) if overlap_start is not None else None
    metadata = chunk.chunk_metadata or {}
    return ChunkResponse(chunk_id=chunk.chunk_id, chunk_index=chunk.chunk_index, text=chunk.text,
        token_count=chunk.token_count, start_offset=chunk.start_offset, end_offset=chunk.end_offset,
        character_count=len(chunk.text), overlap_start_offset=overlap_start, overlap_end_offset=overlap_end,
        overlap_character_count=max(0, (overlap_end or 0) - (overlap_start or 0)),
        page_number=metadata.get("page_number", metadata.get("page")), metadata=metadata, created_at=chunk.created_at)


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
    q: str | None = Query(None, min_length=1, max_length=200),
    min_tokens: int | None = Query(None, ge=0),
    max_tokens: int | None = Query(None, ge=0),
    min_characters: int | None = Query(None, ge=0),
    max_characters: int | None = Query(None, ge=0),
    user: CurrentUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
):
    repository = ChunkRepository(session)
    document = await repository.get_owned_document(document_id, user.userId)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found.")
    chunks, total, average = await repository.page(document_id, page, page_size, query=q,
        min_tokens=min_tokens, max_tokens=max_tokens, min_characters=min_characters, max_characters=max_characters)
    previous = await repository.get_by_index(document_id, chunks[0].chunk_index - 1) if chunks and chunks[0].chunk_index else None
    settings = get_settings()
    items=[]
    for chunk in chunks:
        items.append(_response(chunk, previous)); previous=chunk
    return ChunkPage(items=items, page=page, page_size=page_size, total=total, average_tokens=average,
        chunk_size=settings.chunk_size, chunk_overlap=settings.chunk_overlap, total_characters=len(document.extracted_text), search_query=q)

@router.get("/{document_id}/chunks/index/{chunk_index}", response_model=ChunkResponse)
async def get_document_chunk_by_index(document_id: str, chunk_index: int, user: CurrentUser = Depends(get_current_user),
                                      session: AsyncSession = Depends(get_db)):
    repository=ChunkRepository(session)
    document=await repository.get_owned_document(document_id,user.userId)
    if document is None: raise HTTPException(status_code=404,detail="Document not found.")
    chunk=await repository.get_by_index(document_id,chunk_index)
    if chunk is None: raise HTTPException(status_code=404,detail="Chunk not found.")
    previous=await repository.get_by_index(document_id,chunk_index-1) if chunk_index else None
    return _response(chunk,previous)

@router.get("/{document_id}/chunks/{chunk_id}", response_model=ChunkResponse)
async def get_document_chunk(document_id: str, chunk_id: str, user: CurrentUser = Depends(get_current_user),
                             session: AsyncSession = Depends(get_db)):
    repository=ChunkRepository(session)
    document=await repository.get_owned_document(document_id,user.userId)
    if document is None: raise HTTPException(status_code=404,detail="Document not found.")
    chunk=await repository.get_chunk(document_id,chunk_id)
    if chunk is None: raise HTTPException(status_code=404,detail="Chunk not found.")
    previous=await repository.get_by_index(document_id,chunk.chunk_index-1) if chunk.chunk_index else None
    return _response(chunk,previous)


@router.post("/{document_id}/reprocess", response_model=ChunkPage)
async def reprocess_document(document_id: str, user: CurrentUser = Depends(get_current_user), session: AsyncSession = Depends(get_db)):
    service = _service(session)
    chunks = await service.reprocess_document(document_id, user.userId)
    if chunks is None:
        raise HTTPException(status_code=404, detail="Document not found.")
    settings = get_settings()
    average = sum(c.token_count for c in chunks) / len(chunks) if chunks else 0
    previous=None; items=[]
    for chunk in chunks[:20]: items.append(_response(chunk,previous)); previous=chunk
    return ChunkPage(items=items, page=1, page_size=20, total=len(chunks), average_tokens=average,
        chunk_size=settings.chunk_size, chunk_overlap=settings.chunk_overlap,
        total_characters=max((chunk.end_offset for chunk in chunks), default=0))
