"""
Documents Route
===============
Manages document ingestion into the vector store.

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
       parse → chunk → embed → store in Qdrant
  4. Return { document_id, filename, chunks_created, status }
"""

import uuid
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, CurrentUser
from app.ingestion.pipeline import IngestPipeline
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

router = APIRouter()

ALLOWED_EXTENSIONS = {".txt", ".md", ".markdown", ".pdf"}


class IngestResponse(BaseModel):
    document_id: str
    filename: str
    chunks_created: int
    status: str
    object_key: str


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
) -> int:
    """Application boundary between upload orchestration and chunking domain."""
    settings = get_settings()
    document = Document(
        id=document_id, owner_id=owner_id, filename=filename,
        content_type=content_type, file_size=len(content),
        extracted_text=parse_file(filename, content), status="PROCESSING",
    )
    session.add(document)
    await session.flush()
    service = ChunkingService(
        session,
        FixedSizeChunkingStrategy(TiktokenTokenizer(settings.tokenizer_encoding)),
        ChunkingConfig(chunk_size=settings.chunk_size, chunk_overlap=settings.chunk_overlap),
    )
    return len(await service.process(document))


@router.post("", response_model=IngestResponse)
async def ingest_document(
    file: UploadFile = File(...),
    user: CurrentUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
):
    """
    Upload a document and ingest it into the vector store.

    The file is parsed, chunked, embedded, and stored in Qdrant.
    Returns the number of chunks created — useful for debugging chunk strategy.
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
    pipeline = IngestPipeline()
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

    try:
        chunks_created = await pipeline.run(
            document_id=document_id,
            filename=filename,
            content=content,
            uploader_id=user.userId,
        )
    except Exception:
        # Avoid leaving an orphaned original when vector ingestion fails.
        try:
            await storage.delete(object_key)
        except Exception:
            pass
        raise

    # Step 2 persistence is independent of embeddings/vector storage. It keeps
    # source text and token-aware ordered chunks in PostgreSQL.
    chunks_created = await _persist_document_chunks(
        session,
        document_id=document_id,
        owner_id=user.userId,
        filename=filename,
        content_type=file.content_type or "application/octet-stream",
        content=content,
    )

    await get_document_list_cache().invalidate(user.userId)

    return IngestResponse(
        document_id=document_id,
        filename=filename,
        chunks_created=chunks_created,
        status="ingested",
        object_key=object_key,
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
    Remove all vector chunks for a document from Qdrant.

    This does NOT check ownership — any authenticated user can delete any document.
    Add an ownership check here if needed (compare uploader_id to user.userId).
    """
    document = await ChunkRepository(session).get_owned_document(document_id, user.userId)
    storage = get_s3_storage()
    if document is None and not await storage.document_exists(owner_id=user.userId, document_id=document_id):
        raise HTTPException(status_code=404, detail="Document not found.")

    from app.retrieval.retriever import get_retriever
    await get_retriever().delete_document(document_id)
    await storage.delete_document(owner_id=user.userId, document_id=document_id)
    if document is not None:
        await session.delete(document)
        await session.commit()
    await get_document_list_cache().invalidate(user.userId)
    return DeleteResponse(document_id=document_id, status="deleted")
