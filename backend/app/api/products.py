"""Protected REST API for product management."""

from __future__ import annotations

import re
import unicodedata
from pathlib import Path
from uuid import uuid4

import aiofiles
from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import get_settings
from app.core.deps import get_current_admin
from app.db.session import get_db
from app.models import AdminUser, Category, MediaFile, OrderItem, Product, ProductImage, ProductVariant
from app.schemas.admin import ManagedProductCreate, ProductAdminResponse
from app.services.pricing import discounted_unit_price

router = APIRouter(prefix="/api/products", tags=["Produits — administration"])

MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024
MAX_IMAGES_PER_UPLOAD = 10


def _image_extension(content: bytes) -> str | None:
    if content.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return ".webp"
    return None


def _slugify(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", normalized).strip("-").lower()
    return slug[:200] or "produit"


async def _unique_slug(
    db: AsyncSession, name: str, requested: str | None, exclude_id: int | None = None
) -> str:
    base = _slugify(requested or name)
    slug = base
    suffix = 2
    while True:
        statement = select(Product.id).where(Product.slug == slug)
        if exclude_id is not None:
            statement = statement.where(Product.id != exclude_id)
        if not await db.scalar(statement):
            return slug
        tail = f"-{suffix}"
        slug = f"{base[: 200 - len(tail)]}{tail}"
        suffix += 1


async def _get_product(db: AsyncSession, product_id: int, *, lock: bool = False) -> Product:
    query = (
        select(Product)
        .where(Product.id == product_id)
        .options(
            selectinload(Product.images),
            selectinload(Product.variants),
        )
    )
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    result = await db.execute(query)
    product = result.scalar_one_or_none()
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produit introuvable.")
    return product


def _admin_payload(product: Product) -> dict:
    return {
        "id": product.id,
        "public_id": product.public_id,
        "name": product.name,
        "slug": product.slug,
        "description": product.description,
        "category_type": product.category_type,
        "taste": product.taste,
        "discount_percent": product.discount_percent,
        "video_url": product.video_url,
        "ingredients": product.ingredients,
        "allergens": product.allergens,
        "preorder_delay_days": product.preorder_delay_days,
        "is_published": product.is_published,
        "is_available": product.is_available,
        "sort_order": product.sort_order,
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
                "is_default": variant.is_default,
                "sort_order": variant.sort_order,
                "stock_quantity": variant.stock_quantity,
                "track_stock": variant.track_stock,
                "filling": variant.filling,
                "price_to_confirm": variant.price_to_confirm,
            }
            for variant in product.variants
        ],
        "images": product.images,
        "created_at": product.created_at,
        "updated_at": product.updated_at,
    }


async def _apply_fields(db: AsyncSession, product: Product, payload: ManagedProductCreate, slug: str) -> None:
    product.name = payload.name.strip()
    product.slug = slug
    product.description = payload.description.strip()
    category = "plat" if payload.category == "plats" else payload.category
    if product.category_id is None or product.category_type not in (payload.category, category):
        category_slug = "plats" if category == "plat" else category
        product.category_id = await db.scalar(select(Category.id).where(Category.slug == category_slug))
    product.category_type = category
    product.taste = payload.taste.strip()
    product.ingredients = payload.ingredients
    product.allergens = payload.allergens
    product.preorder_delay_days = payload.preorder_delay_days
    product.is_published = payload.is_active
    product.is_available = payload.is_available
    product.discount_percent = payload.discount_percent
    product.video_url = str(payload.video_url) if payload.video_url else None
    product.sort_order = payload.sort_order


def _sync_children(product: Product, payload: ManagedProductCreate) -> None:
    variants_by_id = {variant.id: variant for variant in product.variants}
    retained_variant_ids: set[int] = set()
    for data in payload.variants:
        variant = variants_by_id.get(data.id) if data.id is not None else None
        if data.id is not None and variant is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"La variante {data.id} n'appartient pas à ce produit.",
            )
        if variant is None:
            variant = ProductVariant(product_id=product.id)
            product.variants.append(variant)
        else:
            retained_variant_ids.add(variant.id)
        variant.name = data.name.strip()
        variant.price = data.price
        variant.unit = data.unit
        variant.is_available = data.is_available
        variant.is_default = data.is_default
        variant.sort_order = data.sort_order
        if data.id is None or "stock_quantity" in data.model_fields_set:
            variant.stock_quantity = data.stock_quantity
        variant.track_stock = data.track_stock
        if data.id is None or "price_to_confirm" in data.model_fields_set:
            variant.price_to_confirm = data.price_to_confirm

    for variant in list(product.variants):
        if variant.id is not None and variant.id not in retained_variant_ids and all(
            data.id != variant.id for data in payload.variants
        ):
            product.variants.remove(variant)

    images_by_id = {image.id: image for image in product.images}
    retained_image_ids: set[int] = set()
    for data in payload.images:
        image = images_by_id.get(data.id) if data.id is not None else None
        if data.id is not None and image is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"L'image {data.id} n'appartient pas à ce produit.",
            )
        if image is None:
            image = ProductImage(product_id=product.id)
            product.images.append(image)
        else:
            retained_image_ids.add(image.id)
        image.image_url = data.image_url
        image.alt_text = data.alt_text
        image.sort_order = data.sort_order
        image.is_main = data.is_main

    for image in list(product.images):
        if image.id is not None and image.id not in retained_image_ids and all(
            data.id != image.id for data in payload.images
        ):
            product.images.remove(image)


MEDIA_CONTENT_TYPES = {
    ".jpg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}


@router.post("/images", status_code=status.HTTP_201_CREATED)
async def upload_product_images(
    files: list[UploadFile] = File(...),
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
) -> dict:
    if not files:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Sélectionnez au moins une image.",
        )
    if len(files) > MAX_IMAGES_PER_UPLOAD:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Vous pouvez importer au maximum {MAX_IMAGES_PER_UPLOAD} images à la fois.",
        )

    uploads: list[tuple[str, bytes]] = []
    for uploaded_file in files:
        content = await uploaded_file.read(MAX_IMAGE_SIZE_BYTES + 1)
        if len(content) > MAX_IMAGE_SIZE_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="Chaque image doit peser au maximum 10 Mo.",
            )
        extension = _image_extension(content)
        if extension is None:
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail="Format non pris en charge. Utilisez une image JPG, PNG ou WEBP.",
            )
        uploads.append((extension, content))

    media_root = Path(get_settings().media_root)
    media_root.mkdir(parents=True, exist_ok=True)
    saved_images = []
    for extension, content in uploads:
        filename = f"{uuid4().hex}{extension}"
        content_type = MEDIA_CONTENT_TYPES.get(extension, "application/octet-stream")
        db.add(MediaFile(filename=filename, content_type=content_type, data=content))
        try:
            async with aiofiles.open(media_root / filename, "wb") as image_file:
                await image_file.write(content)
        except OSError:
            pass
        saved_images.append({"image_url": f"/media/{filename}"})
    await db.commit()
    return {"images": saved_images}


@router.get("", response_model=list[ProductAdminResponse])
async def list_products(
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
) -> list[dict]:
    result = await db.execute(
        select(Product)
        .options(selectinload(Product.images), selectinload(Product.variants))
        .order_by(Product.sort_order, Product.name, Product.id)
    )
    return [_admin_payload(product) for product in result.scalars().all()]


@router.post(
    "",
    response_model=ProductAdminResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_product(
    payload: ManagedProductCreate,
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
) -> dict:
    product = Product()
    product.slug = await _unique_slug(db, payload.name, payload.slug)
    await _apply_fields(db, product, payload, product.slug)
    db.add(product)
    await db.flush()
    product = await _get_product(db, product.id)
    _sync_children(product, payload)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Un produit utilise déjà ce slug.",
        ) from exc
    return _admin_payload(await _get_product(db, product.id))


@router.get("/{product_id}", response_model=ProductAdminResponse)
async def get_product(
    product_id: int,
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
) -> dict:
    return _admin_payload(await _get_product(db, product_id))


@router.put("/{product_id}", response_model=ProductAdminResponse)
async def replace_product(
    product_id: int,
    payload: ManagedProductCreate,
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
) -> dict:
    product = await _get_product(db, product_id, lock=True)
    removed_ids = {variant.id for variant in product.variants} - {variant.id for variant in payload.variants}
    if removed_ids and await db.scalar(
        select(OrderItem.id).where(OrderItem.variant_id.in_(removed_ids)).limit(1)
    ) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Une variante est référencée par une commande. Désactivez-la pour conserver son historique.",
        )
    requested_slug = payload.slug or product.slug
    slug = await _unique_slug(db, payload.name, requested_slug, exclude_id=product_id)
    await _apply_fields(db, product, payload, slug)
    _sync_children(product, payload)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Un produit utilise déjà ce slug.",
        ) from exc
    return _admin_payload(await _get_product(db, product_id))


@router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_product(
    product_id: int,
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
) -> Response:
    product = await _get_product(db, product_id, lock=True)
    order_item_count = await db.scalar(
        select(func.count(OrderItem.id)).where(OrderItem.product_id == product_id)
    )
    if order_item_count:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "Ce produit est référencé par des commandes et ne peut pas être supprimé. "
                "Désactivez-le pour le retirer du menu sans modifier l'historique."
            ),
        )

    for variant in list(product.variants):
        await db.delete(variant)
    for image in list(product.images):
        await db.delete(image)
    await db.delete(product)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
