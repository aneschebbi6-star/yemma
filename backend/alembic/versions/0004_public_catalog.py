"""Import the public menu with persistent variant identifiers.

Revision ID: 0004_public_catalog
Revises: 0003_order_variant_reference
"""

import json
import logging
import re
import unicodedata
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path
from uuid import uuid4

import sqlalchemy as sa
from alembic import op

revision = "0004_public_catalog"
down_revision = "0003_order_variant_reference"
branch_labels = None
depends_on = None

logger = logging.getLogger("alembic.runtime.migration")


def _key(value):
    text = unicodedata.normalize("NFKD", value.casefold())
    return re.sub(r"[^a-z0-9]", "", text)


def _matches_variant(row, source):
    if row.unit != source["unit"]:
        return False
    name, filling = _key(source["name"]), _key(source.get("filling", ""))
    if row.filling:
        return _key(row.name) == name and _key(row.filling) == filling
    return _key(row.name) in {filling + name, name + filling}


def _import_variants(connection, variants, product_id, slug, sources):
    rows = list(connection.execute(sa.select(variants).where(variants.c.product_id == product_id)))
    has_default = any(row.is_default for row in rows)
    for source in sources:
        legacy_id = source["legacy_cart_id"]
        if any(row.legacy_cart_id == legacy_id for row in rows):
            continue
        matches = [row for row in rows if not row.legacy_cart_id and _matches_variant(row, source)]
        if len(matches) > 1 or (not matches and source.get("filling") and any(
            not row.filling and _key(row.name) == _key(source["name"]) for row in rows
        )):
            raise RuntimeError(f"Variante ambiguë à rapprocher pour {slug}: {legacy_id}")

        if matches:
            row = matches[0]
            if row.price != Decimal(source["price"]):
                logger.info("Prix PostgreSQL conservé pour %s (%s)", slug, legacy_id)
            values = dict(legacy_cart_id=legacy_id, price_to_confirm=source["price_to_confirm"])
            if source.get("filling") and not row.filling:
                values.update(filling=source["filling"], name=source["name"])
            if source["is_default"] and not has_default:
                values["is_default"] = has_default = True
            connection.execute(variants.update().where(variants.c.id == row.id).values(**values))
            continue

        values = dict(
            source, product_id=product_id, public_id=str(uuid4()), price=Decimal(source["price"]),
            stock_quantity=0, track_stock=False,
        )
        values["is_default"] = source["is_default"] and not has_default
        has_default = has_default or values["is_default"]
        connection.execute(variants.insert().values(**values))


def import_catalog(connection):
    snapshot = json.loads(Path(__file__).with_name("catalog_0004.json").read_text(encoding="utf-8"))
    metadata = sa.MetaData()
    categories, products, images, variants = (
        sa.Table(name, metadata, autoload_with=connection)
        for name in ("categories", "products", "product_images", "product_variants")
    )
    now = datetime.now(UTC)
    category_ids = {}
    for source in snapshot["categories"]:
        row = connection.execute(sa.select(categories).where(categories.c.slug == source["slug"])).one_or_none()
        if row is None:
            category_ids[source["slug"]] = connection.execute(
                categories.insert().values(**source, is_active=True, created_at=now, updated_at=now)
            ).inserted_primary_key[0]
        else:
            category_ids[row.slug] = row.id
            fields = {key: source[key] for key in ("description", "image_url") if not row._mapping[key]}
            if fields:
                connection.execute(categories.update().where(categories.c.id == row.id).values(**fields))

    for source in snapshot["products"]:
        slug = source["slug"]
        category = source["category"]
        fields = {key: value for key, value in source.items() if key not in {"category", "images", "variants"}}
        fields["category_id"] = category_ids[category]
        fields["category_type"] = "plat" if category == "plats" else category
        row = connection.execute(sa.select(products).where(products.c.slug == slug)).one_or_none()
        if row is None:
            fields.setdefault("image_to_confirm", False)
            product_id = connection.execute(products.insert().values(
                **fields, public_id=str(uuid4()), is_published=True, discount_percent=0,
                created_at=now, updated_at=now,
            )).inserted_primary_key[0]
        else:
            product_id = row.id
            missing = {key: value for key, value in fields.items() if row._mapping[key] is None or row._mapping[key] == ""}
            if missing:
                connection.execute(products.update().where(products.c.id == product_id).values(**missing))
        existing_images = connection.execute(sa.select(images).where(images.c.product_id == product_id)).all()
        for image in source["images"]:
            if not any(existing.image_url == image["image_url"] for existing in existing_images):
                is_main = image["is_main"] and not any(existing.is_main for existing in existing_images)
                connection.execute(images.insert().values(**(image | {"is_main": is_main}), product_id=product_id))
        _import_variants(connection, variants, product_id, slug, source["variants"])

    for demo in snapshot["legacy_demo_products"]:
        _unpublish_original_demo(connection, products, images, variants, demo)


def _unpublish_original_demo(connection, products, images, variants, demo):
    """Keep the old sample rows without exposing them on the original public menu."""
    row = connection.execute(sa.select(products).where(products.c.slug == demo["slug"])).one_or_none()
    if row is None or not row.is_published or not row.is_available:
        return
    if row.discount_percent or row.video_url or row.preorder_delay_days or row.sort_order:
        return
    fields = ("name", "description", "category_type", "taste", "allergens", "ingredients")
    if any(row._mapping[key] != demo[key] for key in fields):
        return

    image_urls = connection.scalars(sa.select(images.c.image_url).where(images.c.product_id == row.id)).all()
    if image_urls != [demo["image"]]:
        return
    saved_variants = connection.execute(sa.select(variants).where(variants.c.product_id == row.id)).all()
    expected = {(item["name"], Decimal(item["price"]), item["unit"]) for item in demo["variants"]}
    actual = {(item.name, item.price, item.unit) for item in saved_variants}
    if len(saved_variants) != len(expected) or actual != expected:
        return
    if any(item.track_stock or not item.is_available for item in saved_variants):
        return
    connection.execute(products.update().where(products.c.id == row.id).values(is_published=False))
    logger.info("Produit de démonstration conservé et retiré de la carte publique: %s", row.slug)


def upgrade():
    op.add_column("products", sa.Column("fillings", sa.JSON(), nullable=True))
    op.add_column("products", sa.Column("image_to_confirm", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("product_variants", sa.Column("filling", sa.String(150), nullable=True))
    op.add_column("product_variants", sa.Column("price_to_confirm", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("product_variants", sa.Column("legacy_cart_id", sa.String(255), nullable=True))
    op.create_index("ix_products_public_id", "products", ["public_id"], unique=True)
    op.create_unique_constraint("uq_product_variants_public_id", "product_variants", ["public_id"])
    op.create_unique_constraint("uq_product_variants_legacy_cart_id", "product_variants", ["legacy_cart_id"])
    import_catalog(op.get_bind())


def downgrade():
    raise RuntimeError("Cette migration contient des données de catalogue à conserver.")
