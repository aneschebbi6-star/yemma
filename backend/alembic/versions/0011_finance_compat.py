"""Bring early accounting installations up to the current schema."""
from alembic import op

revision = "0011_finance_compat"
down_revision = "0010_finance_management"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
        ALTER TABLE finance_expenses ADD COLUMN IF NOT EXISTS original_id INTEGER
            REFERENCES finance_expenses (id) ON DELETE RESTRICT
    """)
    op.execute("CREATE INDEX IF NOT EXISTS ix_finance_expenses_original_id ON finance_expenses (original_id)")
    op.execute("ALTER TABLE finance_documents ADD COLUMN IF NOT EXISTS tax_breakdown JSON")
    op.execute("ALTER TABLE finance_documents ADD COLUMN IF NOT EXISTS voided_on DATE")
    op.execute("ALTER TABLE finance_documents ADD COLUMN IF NOT EXISTS replacement BOOLEAN NOT NULL DEFAULT false")
    op.execute("ALTER TABLE finance_documents ALTER COLUMN replacement DROP DEFAULT")


def downgrade():
    # The columns are already defined by the canonical 0009 migration.
    pass
