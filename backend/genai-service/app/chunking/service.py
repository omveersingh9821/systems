"""Transactional orchestration for initial chunking and reprocessing."""
from __future__ import annotations

import time
import structlog
from sqlalchemy.ext.asyncio import AsyncSession

from app.chunking.models import DocumentChunk
from app.chunking.repository import ChunkRepository
from app.chunking.schemas import ChunkingConfig
from app.chunking.strategies.base import ChunkingStrategy
from app.documents.models import Document
from app.observability import get_observability

log = structlog.get_logger()


class ChunkingService:
    def __init__(self, session: AsyncSession, strategy: ChunkingStrategy, config: ChunkingConfig):
        self.session = session
        self.repository = ChunkRepository(session)
        self.strategy = strategy
        self.config = config

    async def process(self, document: Document) -> list[DocumentChunk]:
        started = time.perf_counter()
        metadata = {"document_id": document.id, "filename": document.filename, "content_type": document.content_type}
        obs=get_observability()
        try:
            with obs.span("document.chunk",attributes={"chunking.strategy":"fixed_size_token_window",
                    "chunking.chunk_size":self.config.chunk_size,"chunking.overlap":self.config.chunk_overlap}) as span:
                results = self.strategy.chunk(document.extracted_text, self.config, metadata)
                span.set(chunk_count=len(results),latency=time.perf_counter()-started)
            chunks = [DocumentChunk(document_id=document.id, chunk_index=index, text=result.text, token_count=result.token_count, start_offset=result.start_offset, end_offset=result.end_offset, chunk_metadata=result.metadata) for index, result in enumerate(results)]
            await self.repository.replace_chunks(document.id, chunks)
            document.status = "PROCESSED"
            document.processing_error = None
            await self.session.commit()
            log.info("document.chunking.completed", document_id=document.id, chunk_count=len(chunks), chunk_size=self.config.chunk_size, chunk_overlap=self.config.chunk_overlap, processing_duration=time.perf_counter() - started, status=document.status)
            return chunks
        except Exception as exc:
            await self.session.rollback()
            log.error("document.chunking.failed", document_id=document.id, chunk_count=0, chunk_size=self.config.chunk_size, chunk_overlap=self.config.chunk_overlap, processing_duration=time.perf_counter() - started, status="FAILED", error=type(exc).__name__)
            raise

    async def reprocess_document(self, document_id: str, owner_id: str) -> list[DocumentChunk] | None:
        document = await self.repository.get_owned_document(document_id, owner_id)
        if document is None:
            return None
        return await self.process(document)
