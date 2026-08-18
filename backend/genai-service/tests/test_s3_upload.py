"""Tests for persistence of RAG document uploads in S3."""

from unittest.mock import AsyncMock, patch
from types import SimpleNamespace
import pytest

from app.embeddings.exceptions import EmbeddingUnavailableError
from app.embeddings.models import BatchEmbeddingResult, EmbeddingResult


def test_ingest_uploads_original_to_s3(client, auth_headers):
    storage = AsyncMock()
    storage.upload.return_value = (
        "users/test-user-001/documents/doc-id/architecture.md"
    )
    document = SimpleNamespace(id="doc-id", owner_id="test-user-001", filename="architecture.md", content_type="text/markdown", embedding_status="PENDING", embedding_model=None, embedding_dimensions=None, embedding_error=None, vector_status="PENDING", vector_index=None, vector_error=None)
    chunks = [SimpleNamespace(text="chunk one"), SimpleNamespace(text="chunk two")]
    embedding_service = AsyncMock()
    embedding_service.embed_chunks.return_value = BatchEmbeddingResult(
        embeddings=[
            EmbeddingResult(vector=[0.1, 0.2], dimensions=2, model="test-model"),
            EmbeddingResult(vector=[0.2, 0.3], dimensions=2, model="test-model"),
        ],
        dimensions=2,
        model="test-model",
    )
    vector_service = AsyncMock()
    vector_service.store_document_chunks.return_value = 2
    vector_service.config.index_name = "documents"
    cache = AsyncMock()

    with (
        patch("app.api.routes.documents.uuid.uuid4", return_value="doc-id"),
        patch("app.api.routes.documents.get_s3_storage", return_value=storage),
        patch("app.api.routes.documents.EmbeddingService", return_value=embedding_service),
        patch("app.api.routes.documents.get_vector_store_service", return_value=vector_service),
        patch("app.api.routes.documents.get_document_list_cache", return_value=cache),
        patch("app.api.routes.documents._persist_document_chunks", new=AsyncMock(return_value=(document, chunks))),
    ):
        response = client.post(
            "/api/v1/documents",
            files={"file": ("architecture.md", b"# Architecture", "text/markdown")},
            headers=auth_headers,
        )

    assert response.status_code == 200
    assert response.json()["object_key"] == storage.upload.return_value
    assert response.json()["embeddings_created"] == 2
    assert response.json()["vectors_stored"] == 2
    assert document.embedding_status == "READY"
    assert document.vector_status == "READY"
    storage.upload.assert_awaited_once_with(
        owner_id="test-user-001",
        document_id="doc-id",
        filename="architecture.md",
        content=b"# Architecture",
        content_type="text/markdown",
    )
    cache.invalidate.assert_awaited_once_with("test-user-001")


def test_ingest_records_embedding_failure_without_deleting_source(client, auth_headers):
    storage = AsyncMock()
    storage.upload.return_value = "users/test-user-001/documents/doc-id/broken.txt"
    document = SimpleNamespace(embedding_status="PENDING", embedding_model=None, embedding_dimensions=None, embedding_error=None)
    chunks = [SimpleNamespace(text="content")]
    embedding_service = AsyncMock()
    embedding_service.embed_chunks.side_effect = EmbeddingUnavailableError("provider unavailable")

    with (
        patch("app.api.routes.documents.uuid.uuid4", return_value="doc-id"),
        patch("app.api.routes.documents.get_s3_storage", return_value=storage),
        patch("app.api.routes.documents.EmbeddingService", return_value=embedding_service),
        patch("app.api.routes.documents._persist_document_chunks", new=AsyncMock(return_value=(document, chunks))),
    ):
        response = client.post(
            "/api/v1/documents",
            files={"file": ("broken.txt", b"content", "text/plain")},
            headers=auth_headers,
        )

    assert response.status_code == 503
    assert document.embedding_status == "FAILED"
    storage.delete.assert_not_awaited()


def test_object_key_discards_client_directories():
    from app.storage.s3 import S3DocumentStorage

    key = S3DocumentStorage.object_key("user-1", "doc-1", "../../secret.txt")
    assert key == "users/user-1/documents/doc-1/secret.txt"


def test_list_documents_returns_s3_files(client, auth_headers):
    storage = AsyncMock()
    cache = AsyncMock()
    cache.get.return_value = None
    storage.list_documents.return_value = [
        {
            "document_id": "doc-1",
            "filename": "architecture.pdf",
            "object_key": "users/test-user-001/documents/doc-1/architecture.pdf",
            "file_size": 2048,
            "last_modified": None,
        }
    ]

    with (
        patch("app.api.routes.documents.get_s3_storage", return_value=storage),
        patch("app.api.routes.documents.get_document_list_cache", return_value=cache),
    ):
        response = client.get("/api/v1/documents", headers=auth_headers)

    assert response.status_code == 200
    assert response.json()["total"] == 1
    assert response.json()["documents"][0]["filename"] == "architecture.pdf"
    storage.list_documents.assert_awaited_once_with(owner_id="test-user-001")
    cache.set.assert_awaited_once_with("test-user-001", storage.list_documents.return_value)


def test_list_documents_cache_hit_skips_s3(client, auth_headers):
    cache = AsyncMock()
    cache.get.return_value = [
        {
            "document_id": "cached-doc",
            "filename": "cached.txt",
            "object_key": "users/test-user-001/documents/cached-doc/cached.txt",
            "file_size": 12,
            "last_modified": None,
        }
    ]
    storage = AsyncMock()

    with (
        patch("app.api.routes.documents.get_s3_storage", return_value=storage),
        patch("app.api.routes.documents.get_document_list_cache", return_value=cache),
    ):
        response = client.get("/api/v1/documents", headers=auth_headers)

    assert response.status_code == 200
    assert response.json()["documents"][0]["document_id"] == "cached-doc"
    storage.list_documents.assert_not_awaited()
