"""SQLAlchemy persistence for documents and ordered chunks."""

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.chunking.models import DocumentChunk
from app.documents.models import Document


class ChunkRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def get_owned_document(self, document_id: str, owner_id: str):
        result = await self.session.execute(
            select(Document).where(Document.id == document_id, Document.owner_id == owner_id)
        )
        return result.scalar_one_or_none()

    async def upsert_document(self, *, document_id: str, owner_id: str, filename: str, content_type: str, file_size: int, extracted_text: str) -> Document:
        document = await self.session.get(Document, document_id)
        if document is None:
            document = Document(id=document_id, owner_id=owner_id, filename=filename, content_type=content_type, file_size=file_size, extracted_text=extracted_text, status="PROCESSING")
            self.session.add(document)
        else:
            document.filename = filename
            document.content_type = content_type
            document.file_size = file_size
            document.extracted_text = extracted_text
            document.status = "PROCESSING"
            document.processing_error = None
        return document

    async def replace_chunks(self, document_id: str, chunks: list[DocumentChunk]) -> None:
        await self.session.execute(delete(DocumentChunk).where(DocumentChunk.document_id == document_id))
        self.session.add_all(chunks)

    async def page(self, document_id: str, page: int, page_size: int, *, query: str | None = None,
                   min_tokens: int | None = None, max_tokens: int | None = None,
                   min_characters: int | None = None, max_characters: int | None = None):
        filters = [DocumentChunk.document_id == document_id]
        if query: filters.append(DocumentChunk.text.ilike(f"%{query}%"))
        if min_tokens is not None: filters.append(DocumentChunk.token_count >= min_tokens)
        if max_tokens is not None: filters.append(DocumentChunk.token_count <= max_tokens)
        character_count = DocumentChunk.end_offset - DocumentChunk.start_offset
        if min_characters is not None: filters.append(character_count >= min_characters)
        if max_characters is not None: filters.append(character_count <= max_characters)
        total = await self.session.scalar(select(func.count()).select_from(DocumentChunk).where(*filters)) or 0
        average = await self.session.scalar(select(func.avg(DocumentChunk.token_count)).where(*filters)) or 0
        result = await self.session.execute(
            select(DocumentChunk)
            .where(*filters)
            .order_by(DocumentChunk.chunk_index)
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        return list(result.scalars()), total, float(average)

    async def get_chunk(self, document_id: str, chunk_id: str) -> DocumentChunk | None:
        result = await self.session.execute(select(DocumentChunk).where(
            DocumentChunk.document_id == document_id, DocumentChunk.chunk_id == chunk_id))
        return result.scalar_one_or_none()

    async def get_by_index(self, document_id: str, chunk_index: int) -> DocumentChunk | None:
        result = await self.session.execute(select(DocumentChunk).where(
            DocumentChunk.document_id == document_id, DocumentChunk.chunk_index == chunk_index))
        return result.scalar_one_or_none()

    async def list_for_document(self, document_id: str) -> list[DocumentChunk]:
        result = await self.session.execute(
            select(DocumentChunk)
            .where(DocumentChunk.document_id == document_id)
            .order_by(DocumentChunk.chunk_index)
        )
        return list(result.scalars())
