"""add document vector status

Revision ID: 20260818_03
Revises: 20260818_02
"""

from alembic import op
import sqlalchemy as sa

revision = "20260818_03"
down_revision = "20260818_02"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("documents", sa.Column("vector_status", sa.String(length=32), nullable=False, server_default="PENDING"))
    op.add_column("documents", sa.Column("vector_index", sa.String(length=128), nullable=True))
    op.add_column("documents", sa.Column("vector_error", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("documents", "vector_error")
    op.drop_column("documents", "vector_index")
    op.drop_column("documents", "vector_status")
