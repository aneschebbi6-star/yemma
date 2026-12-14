"""Add order snapshots, versioning, idempotency, stock reservation tracking, and persistent media storage.

Revision ID: 0005_audit_fixes
Revises: 0004_public_catalog
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0005_audit_fixes"
down_revision = "0004_public_catalog"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("orders", sa.Column("customer_name", sa.String(length=200), nullable=True))
    op.add_column("orders", sa.Column("customer_phone", sa.String(length=30), nullable=True))
    op.add_column("orders", sa.Column("customer_email", sa.String(length=255), nullable=True))
    op.add_column("orders", sa.Column("idempotency_key", sa.String(length=64), nullable=True))
    op.add_column(
        "orders",
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
    )
    op.create_index("ix_orders_idempotency_key", "orders", ["idempotency_key"], unique=True)

    op.add_column(
        "order_items",
        sa.Column("reserved_stock_quantity", sa.Integer(), nullable=False, server_default="0"),
    )

    op.create_table(
        "media_files",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("filename", sa.String(length=255), nullable=False),
        sa.Column("content_type", sa.String(length=100), nullable=False),
        sa.Column("data", sa.LargeBinary(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_media_files_filename", "media_files", ["filename"], unique=True)

    # Backfill order contact snapshots from customers
    connection = op.get_bind()
    orders = sa.table(
        "orders",
        sa.column("id", sa.Integer),
        sa.column("customer_id", sa.Integer),
        sa.column("customer_name", sa.String),
        sa.column("customer_phone", sa.String),
        sa.column("customer_email", sa.String),
    )
    customers = sa.table(
        "customers",
        sa.column("id", sa.Integer),
        sa.column("name", sa.String),
        sa.column("phone", sa.String),
        sa.column("email", sa.String),
    )
    connection.execute(
        orders.update()
        .where(orders.c.customer_name.is_(None))
        .values(
            customer_name=sa.select(customers.c.name)
            .where(customers.c.id == orders.c.customer_id)
            .scalar_subquery(),
            customer_phone=sa.select(customers.c.phone)
            .where(customers.c.id == orders.c.customer_id)
            .scalar_subquery(),
            customer_email=sa.select(customers.c.email)
            .where(customers.c.id == orders.c.customer_id)
            .scalar_subquery(),
        )
    )

    # Backfill reserved_stock_quantity for active orders on tracked variants
    order_items = sa.table(
        "order_items",
        sa.column("id", sa.Integer),
        sa.column("order_id", sa.Integer),
        sa.column("variant_id", sa.Integer),
        sa.column("quantity", sa.Integer),
        sa.column("reserved_stock_quantity", sa.Integer),
    )
    orders_status = sa.table(
        "orders",
        sa.column("id", sa.Integer),
        sa.column("status", sa.String),
    )
    variants = sa.table(
        "product_variants",
        sa.column("id", sa.Integer),
        sa.column("track_stock", sa.Boolean),
    )
    tracked_active_items = (
        sa.select(order_items.c.id)
        .select_from(
            order_items.join(orders_status, orders_status.c.id == order_items.c.order_id).join(
                variants, variants.c.id == order_items.c.variant_id
            )
        )
        .where(
            orders_status.c.status.notin_(["cancelled", "refused"]),
            variants.c.track_stock.is_(True),
        )
    )
    connection.execute(
        order_items.update()
        .where(order_items.c.id.in_(tracked_active_items))
        .values(reserved_stock_quantity=order_items.c.quantity)
    )


def downgrade() -> None:
    op.drop_index("ix_media_files_filename", table_name="media_files")
    op.drop_table("media_files")
    op.drop_column("order_items", "reserved_stock_quantity")
    op.drop_index("ix_orders_idempotency_key", table_name="orders")
    op.drop_column("orders", "version")
    op.drop_column("orders", "idempotency_key")
    op.drop_column("orders", "customer_email")
    op.drop_column("orders", "customer_phone")
    op.drop_column("orders", "customer_name")
