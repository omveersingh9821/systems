"""
Document Schemas
================
Pydantic models for the document ingestion API.

Separation of concerns
-----------------------
  DocumentCreate   — what the API accepts (never includes owner_id from client)
  DocumentRecord   — what is stored (includes owner_id from auth token)
  DocumentResponse — what the API returns (no internal fields like extracted_text)
  DocumentDetail   — full response including extracted_text (for GET /{id})

owner_id always comes from the authenticated JWT, never from the request body.
This enforces that a user can only create documents attributed to themselves.
"""

from datetime import datetime
from pydantic import BaseModel, Field


class DocumentRecord(BaseModel):
    """
    The full document as stored in the repository.
    Never returned directly from the API — use DocumentResponse or DocumentDetail.
    """
    document_id: str
    filename: str
    content_type: str
    file_size: int                  # bytes
    created_at: datetime
    owner_id: str                   # userId from auth JWT — set by the service, never by the client
    extracted_text: str             # raw text after parsing


class DocumentResponse(BaseModel):
    """
    Safe public response — omits extracted_text (potentially large).
    Returned by POST /documents and GET /documents.
    """
    document_id: str
    filename: str
    content_type: str
    file_size: int
    created_at: datetime
    owner_id: str


class DocumentDetail(DocumentResponse):
    """
    Full response including extracted_text.
    Returned by GET /documents/{document_id}.
    """
    extracted_text: str


class DocumentListResponse(BaseModel):
    """Paginated list of documents belonging to the authenticated user."""
    documents: list[DocumentResponse]
    total: int
