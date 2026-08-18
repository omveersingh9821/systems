"""
Ingestion Pipeline
==================
Orchestrates the full document ingestion flow end-to-end:

  raw bytes → parse → chunk → embed

This is the only place that touches all four stages. Each stage is
implemented in its own module and is independently testable.

Flow
----
  1. parse_file()        — bytes → plain text
  2. chunk_text()        — text → list[Chunk]
  3. embed_texts()       — list[str] → list[vector]
  4. stop                — vector persistence belongs to Step 4

All stages are logged so you can trace exactly what happened to a document.

Usage
-----
    pipeline = IngestPipeline()
    chunk_count = await pipeline.run(
        document_id="550e8400-...",
        filename="architecture.md",
        content=file_bytes,
        uploader_id="user-abc123",
    )
"""

import structlog

from app.ingestion.parser import parse_file
from app.ingestion.chunker import chunk_text
from app.embeddings.service import EmbeddingService
from app.core.config import get_settings

log = structlog.get_logger()
settings = get_settings()


class IngestPipeline:
    """
    Stateless pipeline — safe to instantiate per request.
    All expensive singletons (EmbeddingService, VectorRetriever) are
    initialized once and reused via the module-level get_retriever().
    """

    def __init__(self):
        self._embedding_service = EmbeddingService()

    async def run(
        self,
        document_id: str,
        filename: str,
        content: bytes,
        uploader_id: str,
    ) -> int:
        """
        Run the full ingestion pipeline for a single document.

        Parameters
        ----------
        document_id : str
            Stable UUID for this document. Used to group/delete chunks.
        filename : str
            Original file name (e.g. "architecture.md").
        content : bytes
            Raw file bytes from the upload.
        uploader_id : str
            userId from the Auth Service JWT — stored in chunk metadata.

        Returns
        -------
        int
            Number of chunks stored in the vector store.
        """
        log.info(
            "pipeline.start",
            document_id=document_id,
            filename=filename,
            bytes=len(content),
        )

        # ── Stage 1: Parse ────────────────────────────────────────────────────
        text = parse_file(filename, content)
        if not text.strip():
            log.warning("pipeline.empty_document", document_id=document_id)
            return 0
        log.info("pipeline.parsed", document_id=document_id, text_len=len(text))

        # ── Stage 2: Chunk ────────────────────────────────────────────────────
        chunks = chunk_text(
            text,
            chunk_size=settings.chunk_size,
            chunk_overlap=settings.chunk_overlap,
        )
        if not chunks:
            log.warning("pipeline.no_chunks", document_id=document_id)
            return 0
        log.info("pipeline.chunked", document_id=document_id, count=len(chunks))

        # ── Stage 3: Embed ────────────────────────────────────────────────────
        result = await self._embedding_service.embed_chunks(chunks)
        log.info("pipeline.embedded", document_id=document_id, vectors=len(result.embeddings), model=result.model, dimensions=result.dimensions)

        # Step 3 deliberately stops here. Step 4 will persist vectors through a
        # separate VectorStore abstraction.
        log.info("pipeline.done", document_id=document_id, embedded=len(chunks))

        return len(chunks)
