"""Router public — Catalogue (catégories et produits)."""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.session import get_db
from app.models import Category, Product
from app.schemas.catalog import CategoryPublic, ProductDetail, ProductListItem
from app.services.pricing import discounted_unit_price

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/catalog", tags=["Catalogue public"])


@router.get("/categories", response_model=list[CategoryPublic])
async def list_categories(
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, str | int]]:
    """Retourne les catégories historiques et celles prises en charge."""
    result = await db.execute(
        select(Category)
        .where(Category.is_active == True)  # noqa: E712
        .order_by(Category.sort_order, Category.name)
    )
    categories = [
        {
            "id": category.id,
            "name": category.name,
            "slug": category.slug,
            "description": category.description or "",
            "image_url": category.image_url or "",
            "sort_order": category.sort_order,
        }
        for category in result.scalars().all()
    ]
    existing_slugs = {category["slug"] for category in categories}
    for index, (name, slug) in enumerate(
        [
            ("Snacks", "snacks"),
            ("Plats", "plat"),
            ("Desserts", "dessert"),
            ("Packs", "packs"),
        ],
        start=1,
    ):
        if slug not in existing_slugs:
            categories.append(
                {
                    "id": 1000 + index,
                    "name": name,
                    "slug": slug,
                    "description": "",
                    "image_url": "",
                    "sort_order": 1000 + index,
                }
            )
    return categories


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
            selectinload(Product.category),
        )
        .order_by(Product.sort_order, Product.name)
    )

    if category:
        if category in {"snacks", "plat", "dessert", "packs"}:
            stmt = stmt.where(Product.category_type == category)
        else:
            result_cat = await db.execute(
                select(Category).where(
                    Category.slug == category, Category.is_active == True  # noqa: E712
                )
            )
            cat = result_cat.scalar_one_or_none()
            if not cat:
                raise HTTPException(status_code=404, detail="Catégorie introuvable.")
            stmt = stmt.where(Product.category_id == cat.id)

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
            selectinload(Product.category),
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
        "sort_order": product.sort_order,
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
            }
            for variant in product.variants
        ],
        "ingredients": product.ingredients,
        "allergens": product.allergens,
        "preorder_delay_days": product.preorder_delay_days,
    }
