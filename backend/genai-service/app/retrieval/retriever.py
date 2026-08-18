"""
Vector Retriever — Pinecone
============================
Stores and retrieves document chunks using cosine similarity over dense vectors.

Why Pinecone?
-------------
- Fully managed — no infrastructure to run or maintain
- Serverless tier: pay per query, no idle cost
- Native metadata filtering (filter by document_id, uploader, etc.)
- Sub-millisecond query latency at scale
- No docker container needed (unlike Qdrant, Chroma)

Index schema
------------
  Name:       settings.pinecone_index  (e.g. "documents")
  Dimension:  1536  (text-embedding-3-small)
  Metric:     cosine
  Spec:       ServerlessSpec (cloud="aws", region="us-east-1")

  Each vector has a metadata payload:
    document_id   str  — groups all chunks from one file
    filename      str  — original file name (shown as source citation)
    uploader_id   str  — userId from auth-service JWT
    chunk_index   int  — position within the document (0-based)
    char_start    int  — character offset in the original text
    char_end      int  — character offset end
    text          str  — the raw chunk text (returned in search results)

Cosine similarity
-----------------
Measures the angle between two vectors. Values range from -1 to 1.
In practice, embedding vectors produce scores from 0 to 1 for text similarity.
1.0 = identical meaning, 0.0 = completely unrelated.

Sync SDK + run_in_executor
---------------------------
Pinecone's Python SDK (v5+) is synchronous by default.
We wrap blocking calls in asyncio's thread pool executor so they don't
block the FastAPI event loop.
"""

import uuid
import asyncio
from functools import lru_cache
from typing import Optional

import structlog
from pinecone import Pinecone, ServerlessSpec

from app.core.config import get_settings

log = structlog.get_logger()
settings = get_settings()


class VectorRetriever:
    """
    Pinecone-backed vector store.

    One instance is shared across requests via the get_retriever() singleton.
    All Pinecone SDK calls are run in a thread pool so they don't block
    FastAPI's async event loop.
    """

    def __init__(self):
        self._pc = Pinecone(api_key=settings.pinecone_api_key)
        self._index_name = settings.pinecone_index
        self._index = None   # initialized in ensure_index()

    def _get_index(self):
        if self._index is None:
            self._index = self._pc.Index(self._index_name)
        return self._index

    # ── Lifecycle ──────────────────────────────────────────────────────────────

    async def ping(self) -> bool:
        """Health check — returns True if Pinecone is reachable."""
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(None, self._pc.list_indexes)
        return True

    async def ensure_index(self) -> None:
        """
        Create the Pinecone index if it doesn't exist.
        Called once at service startup via FastAPI lifespan.
        Idempotent — safe to call multiple times.
        """
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(None, self._ensure_index_sync)

    def _ensure_index_sync(self) -> None:
        existing_names = [idx.name for idx in self._pc.list_indexes()]
        if self._index_name not in existing_names:
            self._pc.create_index(
                name=self._index_name,
                dimension=settings.openai_embedding_dimensions,
                metric="cosine",
                spec=ServerlessSpec(
                    cloud=settings.pinecone_cloud,
                    region=settings.pinecone_region,
                ),
            )
            log.info("retriever.index_created", index=self._index_name)
        else:
            log.info("retriever.index_exists", index=self._index_name)

    # ── Write ──────────────────────────────────────────────────────────────────

    async def store(
        self,
        embeddings: list[list[float]],
        payloads: list[dict],
    ) -> None:
        """
        Upsert embedding vectors with associated metadata.

        Pinecone vector format:
          { "id": str, "values": list[float], "metadata": dict }

        metadata values must be str, int, float, bool, or list[str].
        """
        vectors = [
            {
                "id": str(uuid.uuid4()),
                "values": embedding,
                "metadata": payload,
            }
            for embedding, payload in zip(embeddings, payloads)
        ]
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(
            None,
            lambda: self._get_index().upsert(vectors=vectors),
        )
        log.info("retriever.stored", count=len(vectors), index=self._index_name)

    async def delete_document(self, document_id: str) -> None:
        """
        Remove all vectors for a document using metadata filter.

        Requires Pinecone index to have metadata filtering enabled.
        Serverless indexes support metadata filtering by default.
        """
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(
            None,
            lambda: self._get_index().delete(
                filter={"document_id": {"$eq": document_id}}
            ),
        )
        log.info("retriever.deleted", document_id=document_id)

    # ── Read ───────────────────────────────────────────────────────────────────

    async def retrieve(
        self,
        query_embedding: list[float],
        top_k: int = 5,
        document_id: Optional[str] = None,
    ) -> list[dict]:
        """
        Semantic search over the Pinecone index.

        Returns the top_k most similar vectors, sorted by cosine similarity.

        Parameters
        ----------
        query_embedding : list[float]
            Embedding of the user's query.
        top_k : int
            Number of results to return (typical range: 3–10).
        document_id : Optional[str]
            If set, restrict retrieval to chunks from one document.

        Returns
        -------
        list[dict]
            Each item contains all metadata fields plus:
              score : float — cosine similarity (higher = more relevant)
        """
        query_filter = None
        if document_id:
            query_filter = {"document_id": {"$eq": document_id}}

        loop = asyncio.get_event_loop()
        response = await loop.run_in_executor(
            None,
            lambda: self._get_index().query(
                vector=query_embedding,
                top_k=top_k,
                include_metadata=True,
                filter=query_filter,
            ),
        )

        results = [
            {**(match.metadata or {}), "score": match.score}
            for match in response.matches
        ]
        log.info("retriever.retrieved", count=len(results), top_k=top_k)
        return results


@lru_cache
def get_retriever() -> VectorRetriever:
    """
    Module-level singleton — returns the same instance on every call.
    Safe to call from multiple requests concurrently.
    """
    return VectorRetriever()
