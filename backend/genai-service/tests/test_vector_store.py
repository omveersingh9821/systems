"""Provider-neutral vector-store service tests."""

from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from app.embeddings.models import BatchEmbeddingResult, EmbeddingResult
from app.vector_store.config import VectorStoreConfig
from app.vector_store.exceptions import VectorStoreValidationError
from app.vector_store.models import VectorRecord, VectorSearchResult
from app.vector_store.service import VectorStoreService


def config(**overrides):
    values = dict(
        provider="pinecone",
        index_name="documents",
        dimensions=2,
        metric="cosine",
        cloud="aws",
        region="us-east-1",
        namespace="",
        upsert_batch_size=2,
    )
    values.update(overrides)
    return VectorStoreConfig(**values)


class FakeVectorStore:
    name = "fake"
    dimensions = 2

    def __init__(self):
        self.ensure_ready = AsyncMock()
        self.ping = AsyncMock(return_value=True)
        self.upsert = AsyncMock()
        self.search = AsyncMock(return_value=[])
        self.delete = AsyncMock()


@pytest.mark.asyncio
async def test_upsert_is_batched_and_ordered():
    store = FakeVectorStore()
    service = VectorStoreService(store, config(upsert_batch_size=2))
    records = [VectorRecord(str(i), [0.1, 0.2]) for i in range(5)]
    assert await service.upsert(records) == 5
    assert [[record.id for record in call.args[0]] for call in store.upsert.await_args_list] == [
        ["0", "1"], ["2", "3"], ["4"]
    ]


@pytest.mark.asyncio
async def test_document_chunks_use_stable_ids_and_source_metadata():
    store = FakeVectorStore()
    service = VectorStoreService(store, config())
    chunks = [SimpleNamespace(
        chunk_id="chunk-1", chunk_index=0, text="Leave policy", token_count=2,
        start_offset=0, end_offset=12, chunk_metadata={"page": 1},
    )]
    embeddings = BatchEmbeddingResult(
        embeddings=[EmbeddingResult([0.1, 0.2], 2, "test-model")],
        dimensions=2,
        model="test-model",
    )
    await service.store_document_chunks(
        document_id="doc-1", owner_id="user-1", filename="handbook.pdf",
        content_type="application/pdf", chunks=chunks, embeddings=embeddings,
    )
    record = store.upsert.await_args.args[0][0]
    assert record.id == "chunk-1"
    assert record.metadata["owner_id"] == "user-1"
    assert record.metadata["page"] == 1
    assert record.metadata["text"] == "Leave policy"


@pytest.mark.asyncio
async def test_chunk_and_embedding_counts_must_match():
    service = VectorStoreService(FakeVectorStore(), config())
    with pytest.raises(VectorStoreValidationError, match="counts must match"):
        await service.store_document_chunks(
            document_id="doc", owner_id="user", filename="x.txt", content_type="text/plain",
            chunks=[SimpleNamespace()],
            embeddings=BatchEmbeddingResult([], 2, "test-model"),
        )


@pytest.mark.asyncio
async def test_vector_dimensions_are_validated_before_provider_call():
    store = FakeVectorStore()
    service = VectorStoreService(store, config())
    with pytest.raises(VectorStoreValidationError, match="expected 2"):
        await service.upsert([VectorRecord("id", [0.1])])
    store.upsert.assert_not_awaited()


@pytest.mark.asyncio
async def test_search_always_filters_by_owner_and_document():
    store = FakeVectorStore()
    store.search.return_value = [VectorSearchResult("chunk", 0.9, {"text": "result"})]
    service = VectorStoreService(store, config())
    results = await service.search(
        vector=[0.1, 0.2], owner_id="user-1", document_id="doc-1", top_k=5
    )
    assert results[0].score == 0.9
    assert store.search.await_args.args[2] == {
        "$and": [
            {"owner_id": {"$eq": "user-1"}},
            {"document_id": {"$eq": "doc-1"}},
        ]
    }


@pytest.mark.asyncio
async def test_delete_filters_by_owner_and_document():
    store = FakeVectorStore()
    service = VectorStoreService(store, config())
    await service.delete_document("doc-1", "user-1")
    assert store.delete.await_args.args[0] == {
        "$and": [
            {"document_id": {"$eq": "doc-1"}},
            {"owner_id": {"$eq": "user-1"}},
        ]
    }
