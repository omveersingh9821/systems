"""create documents and document_chunks"""
from alembic import op
import sqlalchemy as sa

revision = "20260818_01"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("documents", sa.Column("id", sa.String(64), primary_key=True), sa.Column("owner_id", sa.String(255), nullable=False), sa.Column("filename", sa.String(1024), nullable=False), sa.Column("content_type", sa.String(255), nullable=False), sa.Column("file_size", sa.BigInteger(), nullable=False), sa.Column("extracted_text", sa.Text(), nullable=False), sa.Column("status", sa.String(32), nullable=False), sa.Column("processing_error", sa.Text()), sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False), sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False))
    op.create_index("ix_documents_owner_id", "documents", ["owner_id"])
    op.create_table("document_chunks", sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True), sa.Column("chunk_id", sa.String(64), nullable=False, unique=True), sa.Column("document_id", sa.String(64), sa.ForeignKey("documents.id", ondelete="CASCADE"), nullable=False), sa.Column("chunk_index", sa.Integer(), nullable=False), sa.Column("text", sa.Text(), nullable=False), sa.Column("token_count", sa.Integer(), nullable=False), sa.Column("start_offset", sa.Integer(), nullable=False), sa.Column("end_offset", sa.Integer(), nullable=False), sa.Column("metadata", sa.JSON(), nullable=False), sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False), sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False), sa.UniqueConstraint("document_id", "chunk_index", name="uq_document_chunk_index"))
    op.create_index("ix_document_chunks_document_id", "document_chunks", ["document_id"])
    op.create_index("ix_document_chunks_document_order", "document_chunks", ["document_id", "chunk_index"])


def downgrade():
    op.drop_table("document_chunks")
    op.drop_table("documents")
