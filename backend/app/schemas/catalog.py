"""Schémas Pydantic v2 pour le catalogue public."""

from __future__ import annotations

from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class CategoryPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str
    description: str | None = None
    image_url: str | None = None
    sort_order: int = 0


class ProductImagePublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    image_url: str | None = None
    alt_text: str | None = None
    sort_order: int = 0
    is_main: bool = False


class ProductVariantPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    public_id: str
    name: str
    price: Decimal
    discounted_price: Decimal
    unit: str
    is_available: bool
    stock_quantity: int
    track_stock: bool
    in_stock: bool
    is_default: bool
    sort_order: int


class ProductListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    public_id: str
    name: str
    slug: str
    description: str | None = None
    is_available: bool
    category: str | None = Field(default=None, validation_alias="category_type")
    taste: str | None = None
    discount_percent: Decimal = Decimal("0")
    video_url: str | None = None
    category_id: int | None = None
    sort_order: int = 0
    # Image principale
    images: list[ProductImagePublic] = Field(default_factory=list)
    # Variantes dans leur ordre d'affichage configuré.
    variants: list[ProductVariantPublic] = Field(default_factory=list)


class ProductDetail(ProductListItem):
    ingredients: str | None = None
    allergens: str | None = None
    preorder_delay_days: int | None = None
