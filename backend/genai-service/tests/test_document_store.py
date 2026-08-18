"""
Tests for Document Store endpoints.

Unit tests: DocumentService + InMemoryDocumentStore (no FastAPI, no mocking)
Integration tests: HTTP endpoints via TestClient (auth mocked via JWT fixture)
"""

import pytest
from datetime import datetime, timezone
from fastapi.testclient import TestClient

from app.documents.schemas import DocumentRecord
from app.documents.store import InMemoryDocumentStore
from app.documents.service import DocumentService


# ── Unit tests: Store ─────────────────────────────────────────────────────────

class TestInMemoryDocumentStore:
    @pytest.fixture
    def store(self):
        return InMemoryDocumentStore()

    def _record(self, document_id="doc-1", owner_id="user-1", filename="test.txt"):
        return DocumentRecord(
            document_id=document_id,
            filename=filename,
            content_type="text/plain",
            file_size=100,
            created_at=datetime.now(timezone.utc),
            owner_id=owner_id,
            extracted_text="Hello world",
        )

    @pytest.mark.asyncio
    async def test_save_and_get(self, store):
        record = self._record()
        await store.save(record)
        result = await store.get("doc-1", "user-1")
        assert result is not None
        assert result.filename == "test.txt"

    @pytest.mark.asyncio
    async def test_get_wrong_owner_returns_none(self, store):
        await store.save(self._record(owner_id="user-1"))
        result = await store.get("doc-1", owner_id="user-2")
        assert result is None

    @pytest.mark.asyncio
    async def test_get_missing_returns_none(self, store):
        result = await store.get("nonexistent", "user-1")
        assert result is None

    @pytest.mark.asyncio
    async def test_list_by_owner_only_own(self, store):
        await store.save(self._record(document_id="d1", owner_id="user-1"))
        await store.save(self._record(document_id="d2", owner_id="user-2"))
        results = await store.list_by_owner("user-1")
        assert len(results) == 1
        assert results[0].document_id == "d1"

    @pytest.mark.asyncio
    async def test_list_empty(self, store):
        results = await store.list_by_owner("nobody")
        assert results == []

    @pytest.mark.asyncio
    async def test_delete_own_document(self, store):
        await store.save(self._record())
        deleted = await store.delete("doc-1", "user-1")
        assert deleted is True
        assert await store.get("doc-1", "user-1") is None

    @pytest.mark.asyncio
    async def test_delete_other_user_document_fails(self, store):
        await store.save(self._record(owner_id="user-1"))
        deleted = await store.delete("doc-1", owner_id="user-2")
        assert deleted is False

    @pytest.mark.asyncio
    async def test_delete_missing_returns_false(self, store):
        deleted = await store.delete("nonexistent", "user-1")
        assert deleted is False


# ── Unit tests: Service ───────────────────────────────────────────────────────

class TestDocumentService:
    @pytest.fixture
    def service(self):
        return DocumentService(store=InMemoryDocumentStore())

    @pytest.mark.asyncio
    async def test_create_sets_owner_id(self, service):
        record = await service.create(
            filename="note.txt",
            content=b"Hello",
            content_type="text/plain",
            owner_id="user-42",
        )
        assert record.owner_id == "user-42"

    @pytest.mark.asyncio
    async def test_create_extracts_text(self, service):
        record = await service.create(
            filename="doc.txt",
            content=b"Extracted content here",
            content_type="text/plain",
            owner_id="user-1",
        )
        assert "Extracted content" in record.extracted_text

    @pytest.mark.asyncio
    async def test_create_records_file_size(self, service):
        content = b"Hello world"
        record = await service.create(
            filename="test.txt",
            content=content,
            content_type="text/plain",
            owner_id="u1",
        )
        assert record.file_size == len(content)

    @pytest.mark.asyncio
    async def test_create_unsupported_type_raises(self, service):
        from fastapi import HTTPException
        with pytest.raises(HTTPException) as exc:
            await service.create(
                filename="image.jpg",
                content=b"fake image",
                content_type="image/jpeg",
                owner_id="u1",
            )
        assert exc.value.status_code == 400

    @pytest.mark.asyncio
    async def test_list_returns_only_own(self, service):
        await service.create("a.txt", b"A", "text/plain", "user-1")
        await service.create("b.txt", b"B", "text/plain", "user-2")
        results = await service.list_for_owner("user-1")
        assert len(results) == 1
        assert results[0].filename == "a.txt"

    @pytest.mark.asyncio
    async def test_delete_own_document(self, service):
        record = await service.create("x.txt", b"content", "text/plain", "u1")
        deleted = await service.delete(record.document_id, "u1")
        assert deleted is True

    @pytest.mark.asyncio
    async def test_delete_other_user_document(self, service):
        record = await service.create("x.txt", b"content", "text/plain", "u1")
        deleted = await service.delete(record.document_id, "u2")  # different owner
        assert deleted is False


# ── Integration tests: HTTP endpoints ─────────────────────────────────────────

class TestDocumentStoreEndpoints:
    def test_upload_requires_auth(self, client):
        response = client.post("/api/v1/documents/store")
        assert response.status_code == 403

    def test_list_requires_auth(self, client):
        response = client.get("/api/v1/documents/store")
        assert response.status_code == 403

    def test_upload_success(self, client, auth_headers):
        response = client.post(
            "/api/v1/documents/store",
            files={"file": ("hello.txt", b"Hello world", "text/plain")},
            headers=auth_headers,
        )
        assert response.status_code == 201
        data = response.json()
        assert data["filename"] == "hello.txt"
        assert data["file_size"] == len(b"Hello world")
        assert "document_id" in data
        assert "owner_id" in data
        assert "extracted_text" not in data  # not in DocumentResponse

    def test_upload_empty_file(self, client, auth_headers):
        response = client.post(
            "/api/v1/documents/store",
            files={"file": ("empty.txt", b"", "text/plain")},
            headers=auth_headers,
        )
        assert response.status_code == 400

    def test_upload_unsupported_type(self, client, auth_headers):
        response = client.post(
            "/api/v1/documents/store",
            files={"file": ("image.jpg", b"fake", "image/jpeg")},
            headers=auth_headers,
        )
        assert response.status_code == 400

    def test_list_empty_initially(self, client, auth_headers):
        response = client.get("/api/v1/documents/store", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert "documents" in data
        assert "total" in data

    def test_get_document_detail(self, client, auth_headers):
        # Upload first
        upload_resp = client.post(
            "/api/v1/documents/store",
            files={"file": ("detail.txt", b"Detail content", "text/plain")},
            headers=auth_headers,
        )
        doc_id = upload_resp.json()["document_id"]

        # Get detail
        get_resp = client.get(f"/api/v1/documents/store/{doc_id}", headers=auth_headers)
        assert get_resp.status_code == 200
        data = get_resp.json()
        assert data["document_id"] == doc_id
        assert "extracted_text" in data
        assert "Detail content" in data["extracted_text"]

    def test_get_nonexistent_document(self, client, auth_headers):
        response = client.get("/api/v1/documents/store/nonexistent-id", headers=auth_headers)
        assert response.status_code == 404

    def test_delete_own_document(self, client, auth_headers):
        upload_resp = client.post(
            "/api/v1/documents/store",
            files={"file": ("todelete.txt", b"bye", "text/plain")},
            headers=auth_headers,
        )
        doc_id = upload_resp.json()["document_id"]

        delete_resp = client.delete(f"/api/v1/documents/store/{doc_id}", headers=auth_headers)
        assert delete_resp.status_code == 204

        get_resp = client.get(f"/api/v1/documents/store/{doc_id}", headers=auth_headers)
        assert get_resp.status_code == 404

    def test_delete_nonexistent_document(self, client, auth_headers):
        response = client.delete("/api/v1/documents/store/ghost-id", headers=auth_headers)
        assert response.status_code == 404
