"""Keep a nullable variant reference on order item snapshots.

Revision ID: 0003_order_variant_reference
Revises: 0002_product_management
"""

from alembic import op
import sqlalchemy as sa

revision = "0003_order_variant_reference"
down_revision = "0002_product_management"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "order_items",
        sa.Column("variant_id", sa.Integer(), nullable=True),
    )
    op.create_foreign_key(
        "fk_order_items_variant_id_product_variants",
        "order_items",
        "product_variants",
        ["variant_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index("ix_order_items_variant_id", "order_items", ["variant_id"])

    connection = op.get_bind()
    order_items = sa.table(
        "order_items",
        sa.column("product_id", sa.Integer),
        sa.column("variant_name", sa.String),
        sa.column("variant_id", sa.Integer),
    )
    variants = sa.table(
        "product_variants",
        sa.column("id", sa.Integer),
        sa.column("product_id", sa.Integer),
        sa.column("name", sa.String),
    )
    matching_variant_id = (
        sa.select(sa.func.min(variants.c.id))
        .where(
            variants.c.product_id == order_items.c.product_id,
            variants.c.name == order_items.c.variant_name,
        )
        .group_by(variants.c.product_id, variants.c.name)
        .having(sa.func.count(variants.c.id) == 1)
        .scalar_subquery()
    )
    connection.execute(
        order_items.update()
        .where(order_items.c.variant_id.is_(None))
        .values(variant_id=matching_variant_id)
    )


def downgrade() -> None:
    op.drop_index("ix_order_items_variant_id", table_name="order_items")
    op.drop_constraint(
        "fk_order_items_variant_id_product_variants",
        "order_items",
        type_="foreignkey",
    )
    op.drop_column("order_items", "variant_id")
