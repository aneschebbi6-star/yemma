"""Extend products, images, and variants for full catalogue management.

Revision ID: 0002_product_management
Revises: 0001_initial
"""

from alembic import op
import sqlalchemy as sa

revision = "0002_product_management"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("products", sa.Column("category_type", sa.String(length=20), nullable=True))
    op.add_column("products", sa.Column("taste", sa.String(length=150), nullable=True))
    op.add_column(
        "products",
        sa.Column(
            "discount_percent",
            sa.Numeric(precision=5, scale=2),
            nullable=False,
            server_default="0",
        ),
    )
    op.add_column("products", sa.Column("video_url", sa.String(length=500), nullable=True))

    op.add_column(
        "product_images",
        sa.Column("is_main", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column(
        "product_variants",
        sa.Column("is_default", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column(
        "product_variants",
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "product_variants",
        sa.Column("stock_quantity", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "product_variants",
        sa.Column("track_stock", sa.Boolean(), nullable=False, server_default=sa.false()),
    )

    connection = op.get_bind()
    images = sa.table(
        "product_images",
        sa.column("id", sa.Integer),
        sa.column("product_id", sa.Integer),
        sa.column("sort_order", sa.Integer),
        sa.column("is_main", sa.Boolean),
    )
    image_alias = images.alias("image_alias")
    first_image = (
        sa.select(image_alias.c.id)
        .where(image_alias.c.product_id == images.c.product_id)
        .order_by(image_alias.c.sort_order, image_alias.c.id)
        .limit(1)
        .correlate(images)
        .scalar_subquery()
    )
    connection.execute(
        images.update().where(images.c.id == first_image).values(is_main=True)
    )

    variants = sa.table(
        "product_variants",
        sa.column("id", sa.Integer),
        sa.column("product_id", sa.Integer),
        sa.column("is_default", sa.Boolean),
    )
    variant_alias = variants.alias("variant_alias")
    first_variant = (
        sa.select(sa.func.min(variant_alias.c.id))
        .where(variant_alias.c.product_id == variants.c.product_id)
        .correlate(variants)
        .scalar_subquery()
    )
    connection.execute(
        variants.update().where(variants.c.id == first_variant).values(is_default=True)
    )


def downgrade() -> None:
    op.drop_column("product_variants", "track_stock")
    op.drop_column("product_variants", "stock_quantity")
    op.drop_column("product_variants", "sort_order")
    op.drop_column("product_variants", "is_default")
    op.drop_column("product_images", "is_main")
    op.drop_column("products", "video_url")
    op.drop_column("products", "discount_percent")
    op.drop_column("products", "taste")
    op.drop_column("products", "category_type")
