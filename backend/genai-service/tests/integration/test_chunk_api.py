"""HTTP contract, pagination, and ownership tests for chunk inspection."""

from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch


def test_chunks_require_auth(client):
    response = client.get("/api/v1/documents/doc-1/chunks")
    assert response.status_code == 403


def test_user_cannot_read_unowned_document(client, auth_headers):
    repository = AsyncMock()
    repository.get_owned_document.return_value = None
    with patch("app.api.routes.document_chunks.ChunkRepository", return_value=repository):
        response = client.get("/api/v1/documents/user-b-document/chunks", headers=auth_headers)
    assert response.status_code == 404
    repository.get_owned_document.assert_awaited_once_with("user-b-document", "test-user-001")


def test_paginated_chunks(client, auth_headers):
    now = datetime.now(timezone.utc)
    document = SimpleNamespace(id="doc-1", filename="company_employee_handbook.pdf", content_type="application/pdf", file_size=2048, status="PROCESSED", processing_error=None, created_at=now, extracted_text="x"*1040)
    chunk = SimpleNamespace(chunk_id="chunk-1", chunk_index=20, text="Employees receive 18 paid leave days.", token_count=8, start_offset=1000, end_offset=1040, chunk_metadata={"filename": document.filename, "page": 1, "section": "Leave Policy"}, created_at=now)
    repository = AsyncMock()
    repository.get_owned_document.return_value = document
    repository.page.return_value = ([chunk], 42, 472.0)
    repository.get_by_index.return_value = None
    with patch("app.api.routes.document_chunks.ChunkRepository", return_value=repository):
        response = client.get("/api/v1/documents/doc-1/chunks?page=2&page_size=20", headers=auth_headers)
    assert response.status_code == 200
    data = response.json()
    assert data["page"] == 2
    assert data["page_size"] == 20
    assert data["total"] == 42
    assert data["items"][0]["metadata"]["section"] == "Leave Policy"
    repository.page.assert_awaited_once_with("doc-1", 2, 20, query=None, min_tokens=None,
        max_tokens=None, min_characters=None, max_characters=None)

def test_exact_overlap_is_derived_from_persisted_offsets(client,auth_headers):
    now=datetime.now(timezone.utc)
    document=SimpleNamespace(id="doc-1",extracted_text="abcdefghij")
    previous=SimpleNamespace(end_offset=5)
    chunk=SimpleNamespace(chunk_id="c2",chunk_index=1,text="defgh",token_count=5,start_offset=3,end_offset=8,
        chunk_metadata={"page":2},created_at=now)
    repository=AsyncMock();repository.get_owned_document.return_value=document
    repository.page.return_value=([chunk],1,5);repository.get_by_index.return_value=previous
    with patch("app.api.routes.document_chunks.ChunkRepository",return_value=repository):
        response=client.get("/api/v1/documents/doc-1/chunks",headers=auth_headers)
    item=response.json()["items"][0]
    assert item["overlap_start_offset"]==3 and item["overlap_end_offset"]==5
    assert item["overlap_character_count"]==2 and item["page_number"]==2
