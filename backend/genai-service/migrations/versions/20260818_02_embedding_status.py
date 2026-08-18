"""add document embedding status

Revision ID: 20260818_02
Revises: 20260818_01
"""

from alembic import op
import sqlalchemy as sa

revision = "20260818_02"
down_revision = "20260818_01"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("documents", sa.Column("embedding_status", sa.String(length=32), nullable=False, server_default="PENDING"))
    op.add_column("documents", sa.Column("embedding_model", sa.String(length=128), nullable=True))
    op.add_column("documents", sa.Column("embedding_dimensions", sa.Integer(), nullable=True))
    op.add_column("documents", sa.Column("embedding_error", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("documents", "embedding_error")
    op.drop_column("documents", "embedding_dimensions")
    op.drop_column("documents", "embedding_model")
    op.drop_column("documents", "embedding_status")
