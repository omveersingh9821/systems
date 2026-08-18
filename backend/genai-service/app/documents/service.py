"""
Document Service
================
Business logic layer between the routes and the storage backend.

Responsibilities
----------------
- Parse uploaded file bytes → plain text
- Build the DocumentRecord (sets owner_id from auth, generates document_id)
- Delegate persistence to the DocumentStore
- Never reads owner_id from request body

This layer is storage-agnostic — it works with any DocumentStore implementation.

Structured logging
------------------
Every operation is logged with structlog. Log entries use dot-separated
event names (document.create, document.delete) for easy filtering.
"""

import uuid
import structlog
from typing import Optional
from datetime import datetime, timezone

from app.documents.schemas import DocumentRecord
from app.documents.store import DocumentStore
from app.ingestion.parser import parse_file

log = structlog.get_logger()

SUPPORTED_CONTENT_TYPES = {
    "text/plain",
    "text/markdown",
    "application/pdf",
}

SUPPORTED_EXTENSIONS = {".txt", ".md", ".markdown", ".pdf"}


def _get_extension(filename: str) -> str:
    return ("." + filename.rsplit(".", 1)[-1].lower()) if "." in filename else ""


class DocumentService:
    """
    Stateless service — safe to instantiate per request.
    Accepts a DocumentStore so it can be tested with an injected mock.
    """

    def __init__(self, store: DocumentStore):
        self._store = store

    async def create(
        self,
        filename: str,
        content: bytes,
        content_type: str,
        owner_id: str,
    ) -> DocumentRecord:
        """
        Parse and store a new document.

        Parameters
        ----------
        filename : str
            Original file name (e.g. "architecture.md").
        content : bytes
            Raw file bytes from the upload.
        content_type : str
            MIME type reported by the client (e.g. "text/plain").
        owner_id : str
            userId from the Auth Service JWT — set by the route, NOT the client.

        Returns
        -------
        DocumentRecord
            The stored record.
        """
        log.info("document.create.start", filename=filename, owner_id=owner_id)

        ext = _get_extension(filename)
        if ext not in SUPPORTED_EXTENSIONS:
            from fastapi import HTTPException
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported file type '{ext}'. Allowed: {sorted(SUPPORTED_EXTENSIONS)}",
            )

        extracted_text = parse_file(filename, content)

        record = DocumentRecord(
            document_id=str(uuid.uuid4()),
            filename=filename,
            content_type=content_type or "application/octet-stream",
            file_size=len(content),
            created_at=datetime.now(timezone.utc),
            owner_id=owner_id,
            extracted_text=extracted_text,
        )

        await self._store.save(record)
        log.info(
            "document.create.done",
            document_id=record.document_id,
            filename=filename,
            file_size=len(content),
            text_len=len(extracted_text),
        )
        return record

    async def get(self, document_id: str, owner_id: str) -> Optional[DocumentRecord]:
        """
        Retrieve a document. Returns None if not found or wrong owner.
        Ownership is enforced in the store — users can only access their own docs.
        """
        record = await self._store.get(document_id, owner_id)
        if record:
            log.info("document.get", document_id=document_id)
        else:
            log.info("document.get.not_found", document_id=document_id, owner_id=owner_id)
        return record

    async def list_for_owner(self, owner_id: str) -> list[DocumentRecord]:
        """Return all documents belonging to the authenticated user."""
        records = await self._store.list_by_owner(owner_id)
        log.info("document.list", owner_id=owner_id, count=len(records))
        return records

    async def delete(self, document_id: str, owner_id: str) -> bool:
        """
        Delete a document. Returns True if deleted, False if not found/wrong owner.
        """
        deleted = await self._store.delete(document_id, owner_id)
        if deleted:
            log.info("document.delete", document_id=document_id)
        else:
            log.info("document.delete.not_found", document_id=document_id, owner_id=owner_id)
        return deleted
