"""
Documents Route
===============
Manages document ingestion through chunk embedding generation.

Endpoints
---------
  POST   /api/v1/documents          — upload + ingest a document
  DELETE /api/v1/documents/{id}     — remove all chunks for a document

Auth
----
All endpoints require a valid JWT (Bearer token from auth-service).
The uploader's userId is stored in every chunk's metadata.

Supported file types
--------------------
  .txt, .md, .markdown    → plain text
  .pdf                    → pypdf text extraction

Flow (POST)
-----------
  1. Validate file type
  2. Generate a document_id (UUID)
  3. Hand off to IngestPipeline:
       parse → chunk → embed (vectors are not persisted in Step 3)
  4. Return { document_id, filename, chunks_created, status }
"""

import uuid
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, CurrentUser
from app.storage.s3 import get_s3_storage
from app.storage.cache import get_document_list_cache
from app.core.database import get_db
from app.documents.models import Document
from app.ingestion.parser import parse_file
from app.chunking.schemas import ChunkingConfig
from app.chunking.service import ChunkingService
from app.chunking.strategies.fixed_size import FixedSizeChunkingStrategy
from app.chunking.tokenizers import TiktokenTokenizer
from app.chunking.repository import ChunkRepository
from app.core.config import get_settings
from app.embeddings.exceptions import EmbeddingError
from app.embeddings.service import EmbeddingService
from app.vector_store.exceptions import VectorStoreError
from app.vector_store.service import get_vector_store_service
from app.observability import get_observability
from app.observability.service import observe_operation

router = APIRouter()

ALLOWED_EXTENSIONS = {".txt", ".md", ".markdown", ".pdf"}


class IngestResponse(BaseModel):
    document_id: str
    filename: str
    chunks_created: int
    status: str
    object_key: str
    embeddings_created: int
    embedding_model: str
    embedding_dimensions: int
    vectors_stored: int


class DeleteResponse(BaseModel):
    document_id: str
    status: str


class StoredDocument(BaseModel):
    document_id: str
    filename: str
    object_key: str
    file_size: int
    last_modified: Optional[datetime] = None


class DocumentListResponse(BaseModel):
    documents: list[StoredDocument]
    total: int


def _get_extension(filename: str) -> str:
    if "." not in filename:
        return ""
    return "." + filename.rsplit(".", 1)[-1].lower()


async def _persist_document_chunks(
    session: AsyncSession,
    *,
    document_id: str,
    owner_id: str,
    filename: str,
    content_type: str,
    content: bytes,
) -> tuple[Document, list]:
    """Application boundary between upload orchestration and chunking domain."""
    settings = get_settings()
    obs=get_observability()
    with obs.span("document.extract",attributes={"document.content_type":content_type,"document.size":len(content)}) as span:
        extracted_text=parse_file(filename,content)
        span.set(extracted_character_count=len(extracted_text))
    document = Document(
        id=document_id, owner_id=owner_id, filename=filename,
        content_type=content_type, file_size=len(content),
        extracted_text=extracted_text, status="PROCESSING",
    )
    session.add(document)
    await session.flush()
    service = ChunkingService(
        session,
        FixedSizeChunkingStrategy(TiktokenTokenizer(settings.tokenizer_encoding)),
        ChunkingConfig(chunk_size=settings.chunk_size, chunk_overlap=settings.chunk_overlap),
    )
    chunks = await service.process(document)
    return document, chunks


@router.post("", response_model=IngestResponse)
@observe_operation("document.ingestion")
async def ingest_document(
    file: UploadFile = File(...),
    user: CurrentUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
):
    """
    Upload, parse, chunk, and generate embeddings for a document.

    Vectors are validated but intentionally not persisted until Step 4.
    """
    ext = _get_extension(file.filename or "")
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Allowed: {sorted(ALLOWED_EXTENSIONS)}",
        )

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="File is empty.")

    document_id = str(uuid.uuid4())
    storage = get_s3_storage()
    filename = file.filename or "unknown"

    try:
        object_key = await storage.upload(
            owner_id=user.userId,
            document_id=document_id,
            filename=filename,
            content=content,
            content_type=file.content_type or "application/octet-stream",
        )
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Document storage is unavailable.") from exc

    document, chunks = await _persist_document_chunks(
        session,
        document_id=document_id,
        owner_id=user.userId,
        filename=filename,
        content_type=file.content_type or "application/octet-stream",
        content=content,
    )
    document.embedding_status = "EMBEDDING"
    await session.commit()
    try:
        embedding_result = await EmbeddingService().embed_chunks(chunks)
    except EmbeddingError as exc:
        document.embedding_status = "FAILED"
        document.embedding_error = "Embedding generation failed."
        await session.commit()
        raise HTTPException(
            status_code=503,
            detail="Document was chunked, but embeddings could not be generated.",
        ) from exc
    document.embedding_status = "READY"
    document.embedding_model = embedding_result.model
    document.embedding_dimensions = embedding_result.dimensions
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
            embeddings=embedding_result,
        )
    except VectorStoreError as exc:
        document.vector_status = "FAILED"
        document.vector_error = "Vector storage failed."
        await session.commit()
        raise HTTPException(
            status_code=503,
            detail="Embeddings were generated, but vectors could not be stored.",
        ) from exc
    document.vector_status = "READY"
    document.vector_index = vector_service.config.index_name
    document.vector_error = None
    await session.commit()
    from app.retrieval.keyword import get_keyword_index
    get_keyword_index().index_document(document.id,[{
        "chunk_id": getattr(c,"chunk_id",f"{document.id}:{index}"), "chunk_index": getattr(c,"chunk_index",index), "text": c.text,
        "metadata": {**getattr(c,"chunk_metadata",{}), "content_type": document.content_type,
                     "created_at": getattr(document,"created_at",None).isoformat() if getattr(document,"created_at",None) else None,
                     "document_version": 1, "visibility": "private"},
    } for index,c in enumerate(chunks)],owner_user_id=document.owner_id,
        document_metadata={"filename":document.filename,"content_type":document.content_type})

    await get_document_list_cache().invalidate(user.userId)

    return IngestResponse(
        document_id=document_id,
        filename=filename,
        chunks_created=len(chunks),
        status="ingested",
        object_key=object_key,
        embeddings_created=len(embedding_result.embeddings),
        embedding_model=embedding_result.model,
        embedding_dimensions=embedding_result.dimensions,
        vectors_stored=vectors_stored,
    )


@router.get("", response_model=DocumentListResponse)
async def list_documents(user: CurrentUser = Depends(get_current_user)):
    """Reload the authenticated user's persisted documents from AWS S3."""
    cache = get_document_list_cache()
    documents = await cache.get(user.userId)
    if documents is not None:
        return DocumentListResponse(documents=documents, total=len(documents))

    try:
        documents = await get_s3_storage().list_documents(owner_id=user.userId)
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Document storage is unavailable.") from exc
    await cache.set(user.userId, documents)
    return DocumentListResponse(documents=documents, total=len(documents))


@router.delete("/{document_id}", response_model=DeleteResponse)
async def delete_document(
    document_id: str,
    user: CurrentUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
):
    """
    Remove an owned document, its source object, and relational chunks.
    """
    document = await ChunkRepository(session).get_owned_document(document_id, user.userId)
    storage = get_s3_storage()
    if document is None and not await storage.document_exists(owner_id=user.userId, document_id=document_id):
        raise HTTPException(status_code=404, detail="Document not found.")

    if document is not None:
        try:
            await get_vector_store_service().delete_document(document_id, user.userId)
        except VectorStoreError as exc:
            raise HTTPException(status_code=503, detail="Vector storage is unavailable.") from exc
    await storage.delete_document(owner_id=user.userId, document_id=document_id)
    if document is not None:
        await session.delete(document)
        await session.commit()
    from app.retrieval.keyword import get_keyword_index
    get_keyword_index().delete_document(document_id)
    await get_document_list_cache().invalidate(user.userId)
    return DeleteResponse(document_id=document_id, status="deleted")
