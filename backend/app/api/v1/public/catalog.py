"""Router public — Catalogue (catégories et produits)."""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from app.db.session import get_db
from app.models import Category, Product
from app.schemas.catalog import CategoryPublic, ProductDetail, ProductListItem
from app.services.pricing import discounted_unit_price

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/catalog", tags=["Catalogue public"])


@router.get("/categories", response_model=list[CategoryPublic])
async def list_categories(
    db: AsyncSession = Depends(get_db),
):
    """Retourne les catégories actives enregistrées en base."""
    result = await db.execute(
        select(Category)
        .where(Category.is_active == True)  # noqa: E712
        .order_by(Category.sort_order, Category.name)
    )
    return result.scalars().all()


@router.get("/products", response_model=list[ProductListItem])
async def list_products(
    category: str | None = Query(default=None, description="Slug de catégorie"),
    limit: int | None = Query(default=None, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
) -> list[ProductListItem]:
    """Retourne les produits publiés, filtrables par catégorie et par limite."""
    try:
        products = await _list_products(category, limit, db)
        return [ProductListItem.model_validate(product) for product in products]
    except HTTPException:
        raise
    except Exception:
        logger.exception("Erreur inattendue lors du chargement du catalogue public")
        raise


async def _list_products(
    category: str | None,
    limit: int | None,
    db: AsyncSession,
) -> list[dict]:
    stmt = (
        select(Product)
        .where(Product.is_published == True)  # noqa: E712
        .options(
            selectinload(Product.images),
            selectinload(Product.variants),
            joinedload(Product.category),
        )
        .order_by(Product.sort_order, Product.name)
    )

    if category:
        slugs = ("plat", "plats") if category in {"plat", "plats"} else (category,)
        categories = select(Category.id).where(Category.slug.in_(slugs), Category.is_active.is_(True))
        if category not in {"snacks", "plat", "plats", "salades", "dessert", "packs"}:
            if await db.scalar(categories.limit(1)) is None:
                raise HTTPException(status_code=404, detail="Catégorie introuvable.")
        stmt = stmt.where(or_(Product.category_type.in_(slugs), Product.category_id.in_(categories)))

    if limit is not None:
        stmt = stmt.limit(limit)

    result = await db.execute(stmt)
    return [_public_product_payload(product) for product in result.scalars().all()]


@router.get("/products/{slug}", response_model=ProductDetail)
async def get_product(slug: str, db: AsyncSession = Depends(get_db)) -> dict:
    """Retourne le détail d'un produit publié par son slug."""
    result = await db.execute(
        select(Product)
        .where(Product.slug == slug, Product.is_published == True)  # noqa: E712
        .options(
            selectinload(Product.images),
            selectinload(Product.variants),
            joinedload(Product.category),
        )
    )
    product = result.scalar_one_or_none()
    if not product:
        raise HTTPException(status_code=404, detail="Produit introuvable.")
    return _public_product_payload(product)


def _public_product_payload(product: Product) -> dict:
    return {
        "id": product.id,
        "public_id": product.public_id,
        "name": product.name,
        "slug": product.slug,
        "description": product.description,
        "is_available": product.is_available,
        "category_type": product.category_type,
        "taste": product.taste,
        "discount_percent": product.discount_percent,
        "video_url": product.video_url,
        "category_id": product.category_id,
        "category_slug": product.category.slug if product.category and product.category.is_active else None,
        "sort_order": product.sort_order,
        "fillings": product.fillings or [],
        "image_to_confirm": product.image_to_confirm,
        "images": product.images,
        "variants": [
            {
                "id": variant.id,
                "public_id": variant.public_id,
                "name": variant.name,
                "price": variant.price,
                "discounted_price": discounted_unit_price(
                    variant.price, product.discount_percent
                ),
                "unit": variant.unit,
                "is_available": variant.is_available,
                "stock_quantity": variant.stock_quantity,
                "track_stock": variant.track_stock,
                "in_stock": not variant.track_stock or variant.stock_quantity > 0,
                "is_default": variant.is_default,
                "sort_order": variant.sort_order,
                "filling": variant.filling,
                "price_to_confirm": variant.price_to_confirm,
                "legacy_cart_id": variant.legacy_cart_id,
            }
            for variant in product.variants
        ],
        "ingredients": product.ingredients,
        "allergens": product.allergens,
        "preorder_delay_days": product.preorder_delay_days,
    }
