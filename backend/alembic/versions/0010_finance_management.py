"""Add optional expense details and configurable categories."""
from alembic import op
import sqlalchemy as sa

revision = "0010_finance_management"
down_revision = "0009_accounting"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("finance_categories", sa.Column("name", sa.String(60), primary_key=True))
    op.add_column("finance_expenses", sa.Column("description", sa.String(500), nullable=True))
    op.alter_column("finance_expenses", "attachment_id", existing_type=sa.Integer(), nullable=True)
    op.alter_column("finance_expenses", "supplier_id", existing_type=sa.Integer(), nullable=True)


def downgrade():
    raise RuntimeError("Cette migration conserve les dépenses sans fournisseur ou justificatif.")
