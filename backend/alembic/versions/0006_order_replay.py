"""Bind order keys to their original payload and retire deleted order keys."""

import sqlalchemy as sa
from alembic import op

revision = "0006_order_replay"
down_revision = "0005_audit_fixes"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("orders", sa.Column("idempotency_fingerprint", sa.String(64)))
    op.create_table(
        "deleted_order_keys",
        sa.Column("key", sa.String(64), primary_key=True),
    )


def downgrade():
    op.drop_table("deleted_order_keys")
    op.drop_column("orders", "idempotency_fingerprint")
