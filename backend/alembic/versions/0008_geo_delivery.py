"""Add delivery snapshots. Existing orders keep their original amounts."""
import sqlalchemy as sa
from alembic import op

revision = "0008_geo_delivery"
down_revision = "0007_admin_sessions"
branch_labels = depends_on = None


def upgrade():
    settings = op.create_table(
        "delivery_settings", sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("config", sa.JSON, nullable=False),
    )
    op.bulk_insert(settings, [{"id": 1, "config": {"enabled": True}}])
    for field in ("latitude", "longitude"):
        op.add_column("orders", sa.Column("delivery_" + field, sa.Numeric(10, 7)))
    op.add_column("orders", sa.Column("delivery_distance_km", sa.Numeric(10, 3)))
    op.add_column("orders", sa.Column("delivery_instructions", sa.Text))
    op.add_column("orders", sa.Column("fulfillment_method", sa.String(10)))


def downgrade():
    raise RuntimeError("Conserver les coordonnées historiques. Utiliser une migration corrective.")
