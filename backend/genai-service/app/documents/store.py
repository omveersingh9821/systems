"""
Document Store — Abstract Storage Layer
========================================
Provides an abstract interface for document persistence so the storage
backend can be swapped without changing route logic.

Current implementation: in-memory (for development/testing).
Future implementations: S3/blob storage, MongoDB, PostgreSQL.

Why abstract storage?
----------------------
- Testability: unit tests use in-memory store, no S3 credentials needed
- Replaceability: swap to S3 by implementing DocumentStore and injecting it
- Separation of concerns: routes don't know HOW documents are stored

How to add a new backend
-------------------------
1. Create a class that inherits from DocumentStore
2. Implement all abstract methods
3. Change get_document_store() to return your new class

Example future backends
-----------------------
  class S3DocumentStore(DocumentStore):
      async def save(self, record): ...  # upload to S3

  class MongoDocumentStore(DocumentStore):
      async def save(self, record): ...  # insert into MongoDB
"""

from abc import ABC, abstractmethod
from functools import lru_cache
from typing import Optional

from app.documents.schemas import DocumentRecord, DocumentResponse


class DocumentStore(ABC):
    """Abstract interface — all storage backends implement these methods."""

    @abstractmethod
    async def save(self, record: DocumentRecord) -> None:
        """Persist a new document record."""

    @abstractmethod
    async def get(self, document_id: str, owner_id: str) -> Optional[DocumentRecord]:
        """
        Retrieve a document by ID.
        Returns None if not found OR if owner_id doesn't match (ownership check).
        """

    @abstractmethod
    async def list_by_owner(self, owner_id: str) -> list[DocumentRecord]:
        """Return all documents belonging to an owner, newest first."""

    @abstractmethod
    async def delete(self, document_id: str, owner_id: str) -> bool:
        """
        Delete a document.
        Returns True if deleted, False if not found or wrong owner.
        Ownership check is done here — a user can only delete their own documents.
        """


class InMemoryDocumentStore(DocumentStore):
    """
    In-memory store for development and testing.

    Data is lost on restart. Not suitable for production.
    """

    def __init__(self):
        self._store: dict[str, DocumentRecord] = {}

    async def save(self, record: DocumentRecord) -> None:
        self._store[record.document_id] = record

    async def get(self, document_id: str, owner_id: str) -> Optional[DocumentRecord]:
        record = self._store.get(document_id)
        if record is None or record.owner_id != owner_id:
            return None
        return record

    async def list_by_owner(self, owner_id: str) -> list[DocumentRecord]:
        owned = [r for r in self._store.values() if r.owner_id == owner_id]
        return sorted(owned, key=lambda r: r.created_at, reverse=True)

    async def delete(self, document_id: str, owner_id: str) -> bool:
        record = self._store.get(document_id)
        if record is None or record.owner_id != owner_id:
            return False
        del self._store[document_id]
        return True


@lru_cache
def get_document_store() -> DocumentStore:
    """
    Returns the active document store singleton.
    Replace InMemoryDocumentStore with your production backend here.
    """
    return InMemoryDocumentStore()
