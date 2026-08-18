"""
Document Store Routes
======================
CRUD endpoints for document management.

All endpoints require authentication. owner_id is always taken from the JWT,
never from the request body — users can only access their own documents.

Endpoints
---------
  POST   /api/v1/documents/store          — upload and store a document
  GET    /api/v1/documents/store          — list my documents
  GET    /api/v1/documents/store/{id}     — get one document (includes extracted_text)
  DELETE /api/v1/documents/store/{id}     — delete my document
"""

import structlog
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status

from app.api.deps import get_current_user, CurrentUser
from app.documents.schemas import DocumentResponse, DocumentDetail, DocumentListResponse
from app.documents.store import get_document_store
from app.documents.service import DocumentService

log = structlog.get_logger()
router = APIRouter()


def _get_service() -> DocumentService:
    return DocumentService(store=get_document_store())


@router.post("", response_model=DocumentResponse, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    user: CurrentUser = Depends(get_current_user),
):
    """
    Upload and store a document.

    - owner_id is taken from the authenticated JWT, NOT from the request body.
    - Supported formats: .txt, .md, .pdf
    - Returns the stored document record (without extracted_text for brevity).
    """
    if not file.filename:
        raise HTTPException(status_code=400, detail="Filename is required.")

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="File is empty.")

    service = _get_service()
    record = await service.create(
        filename=file.filename,
        content=content,
        content_type=file.content_type or "application/octet-stream",
        owner_id=user.userId,   # ← from JWT, not from request
    )

    return DocumentResponse(
        document_id=record.document_id,
        filename=record.filename,
        content_type=record.content_type,
        file_size=record.file_size,
        created_at=record.created_at,
        owner_id=record.owner_id,
    )


@router.get("", response_model=DocumentListResponse)
async def list_documents(
    user: CurrentUser = Depends(get_current_user),
):
    """
    List all documents belonging to the authenticated user.
    Results are sorted newest-first.
    """
    service = _get_service()
    records = await service.list_for_owner(owner_id=user.userId)

    return DocumentListResponse(
        documents=[
            DocumentResponse(
                document_id=r.document_id,
                filename=r.filename,
                content_type=r.content_type,
                file_size=r.file_size,
                created_at=r.created_at,
                owner_id=r.owner_id,
            )
            for r in records
        ],
        total=len(records),
    )


@router.get("/{document_id}", response_model=DocumentDetail)
async def get_document(
    document_id: str,
    user: CurrentUser = Depends(get_current_user),
):
    """
    Get a single document including its extracted text.
    Returns 404 if the document doesn't exist or belongs to another user.
    """
    service = _get_service()
    record = await service.get(document_id=document_id, owner_id=user.userId)

    if record is None:
        raise HTTPException(status_code=404, detail="Document not found.")

    return DocumentDetail(
        document_id=record.document_id,
        filename=record.filename,
        content_type=record.content_type,
        file_size=record.file_size,
        created_at=record.created_at,
        owner_id=record.owner_id,
        extracted_text=record.extracted_text,
    )


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(
    document_id: str,
    user: CurrentUser = Depends(get_current_user),
):
    """
    Delete a document.
    Returns 404 if the document doesn't exist or belongs to another user.
    A user can only delete their own documents.
    """
    service = _get_service()
    deleted = await service.delete(document_id=document_id, owner_id=user.userId)

    if not deleted:
        raise HTTPException(status_code=404, detail="Document not found.")
