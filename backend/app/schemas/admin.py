"""Schémas pour l'authentification et les réponses admin."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, field_validator, model_validator

from app.schemas.orders import OrderItemRequest


# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------


class LoginRequest(BaseModel):
    email: str = Field(min_length=1, max_length=254)
    password: str = Field(min_length=1, max_length=128)


# ---------------------------------------------------------------------------
# Produits — admin
# ---------------------------------------------------------------------------


ProductCategory = Literal["snacks", "plat", "plats", "salades", "dessert", "packs"]
ProductUnit = Literal["piece", "kilo", "personne"]


class ManagedProductVariantCreate(BaseModel):
    id: int | None = Field(default=None, gt=0)
    name: str = Field(..., min_length=1, max_length=150)
    price: Decimal = Field(..., ge=0, max_digits=10, decimal_places=3)
    unit: ProductUnit
    is_available: bool = True
    is_default: bool = False
    sort_order: int = Field(default=0, ge=0)
    stock_quantity: int = Field(default=0, ge=0)
    track_stock: bool = False
    price_to_confirm: bool = False

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Le nom de la variante est obligatoire.")
        return value


class ProductImageInput(BaseModel):
    id: int | None = Field(default=None, gt=0)
    image_url: str = Field(..., min_length=1, max_length=500)
    alt_text: str | None = Field(default=None, max_length=200)
    sort_order: int = Field(default=0, ge=0)
    is_main: bool = False

    @field_validator("image_url")
    @classmethod
    def validate_image_url(cls, value: str) -> str:
        value = value.strip()
        if not value.startswith(("/media/", "/images/produits/")):
            HttpUrl(value)
        return value


class ManagedProductCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    slug: str | None = Field(default=None, min_length=1, max_length=200)
    description: str = Field(..., min_length=1)
    category: ProductCategory
    taste: str = Field(..., min_length=1, max_length=150)
    ingredients: str | None = None
    allergens: str | None = None
    preorder_delay_days: int | None = Field(default=None, ge=0)
    is_active: bool = True
    is_available: bool = True
    discount_percent: Decimal = Field(default=Decimal("0"), ge=0, le=100, max_digits=5, decimal_places=2)
    video_url: HttpUrl | None = None
    sort_order: int = Field(default=0, ge=0)
    variants: list[ManagedProductVariantCreate] = Field(..., min_length=1)
    images: list[ProductImageInput] = Field(..., min_length=1, max_length=30)

    @field_validator("name", "description", "taste")
    @classmethod
    def validate_required_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Ce champ obligatoire ne peut pas être vide.")
        return value

    @model_validator(mode="after")
    def validate_collection_defaults(self) -> "ManagedProductCreate":
        if sum(variant.is_default for variant in self.variants) != 1:
            raise ValueError("Une et une seule variante doit être désignée par défaut.")
        if sum(image.is_main for image in self.images) != 1:
            raise ValueError("Une et une seule image doit être désignée comme image principale.")
        if len({variant.id for variant in self.variants if variant.id is not None}) != sum(
            variant.id is not None for variant in self.variants
        ):
            raise ValueError("Une variante ne peut apparaître qu'une seule fois.")
        if len({image.id for image in self.images if image.id is not None}) != sum(
            image.id is not None for image in self.images
        ):
            raise ValueError("Une image ne peut apparaître qu'une seule fois.")
        return self


class ProductVariantCreate(BaseModel):
    """Compatibility schema for the pre-existing versioned admin route."""

    name: str = Field(..., min_length=1, max_length=150)
    price: Decimal = Field(..., gt=0)
    unit: str = Field(..., pattern="^(piece|kg|portion|person|tray)$")
    is_available: bool = True


class ProductCreate(BaseModel):
    """Compatibility schema for the pre-existing versioned admin route."""

    name: str = Field(..., min_length=1, max_length=200)
    slug: str = Field(..., min_length=1, max_length=200)
    category_id: int | None = None
    description: str | None = None
    ingredients: str | None = None
    allergens: str | None = None
    preorder_delay_days: int | None = None
    is_published: bool = False
    is_available: bool = True
    sort_order: int = 0
    variants: list[ProductVariantCreate] = Field(..., min_length=1)


class ProductVariantUpdate(BaseModel):
    """Compatibility schema for the pre-existing versioned admin route."""

    name: str | None = None
    price: Decimal | None = Field(default=None, ge=0)
    unit: str | None = None
    is_available: bool | None = None


class ProductUpdate(BaseModel):
    """Compatibility schema for the pre-existing versioned admin route."""

    name: str | None = None
    slug: str | None = None
    category_id: int | None = None
    description: str | None = None
    ingredients: str | None = None
    allergens: str | None = None
    preorder_delay_days: int | None = None
    is_published: bool | None = None
    is_available: bool | None = None
    sort_order: int | None = None


class ProductVariantAdminResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    public_id: str
    name: str
    price: Decimal
    discounted_price: Decimal
    unit: str
    is_available: bool
    is_default: bool
    sort_order: int
    stock_quantity: int
    track_stock: bool
    filling: str | None = None
    price_to_confirm: bool = False


class ProductImageAdminResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    image_url: str | None = None
    alt_text: str | None
    sort_order: int
    is_main: bool


class ProductAdminResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    public_id: str
    name: str
    slug: str
    description: str | None
    category: str | None = Field(validation_alias="category_type")
    taste: str | None
    discount_percent: Decimal
    video_url: str | None
    ingredients: str | None
    allergens: str | None
    preorder_delay_days: int | None
    is_active: bool = Field(validation_alias="is_published")
    is_available: bool
    sort_order: int
    variants: list[ProductVariantAdminResponse]
    images: list[ProductImageAdminResponse]
    created_at: datetime | None
    updated_at: datetime | None


# ---------------------------------------------------------------------------
# Catégories — admin
# ---------------------------------------------------------------------------


class CategoryCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=150)
    slug: str = Field(..., min_length=1, max_length=150)
    description: str | None = None
    image_url: str | None = None
    is_active: bool = True
    sort_order: int = 0


class CategoryUpdate(BaseModel):
    name: str | None = None
    slug: str | None = None
    description: str | None = None
    image_url: str | None = None
    is_active: bool | None = None
    sort_order: int | None = None


# ---------------------------------------------------------------------------
# Commandes — admin
# ---------------------------------------------------------------------------


class OrderStatusUpdate(BaseModel):
    status: str = Field(
        ...,
        pattern="^(pending|confirmed|preparing|ready|delivering|delivered|cancelled|refused)$",
    )
    internal_notes: str | None = None
    version: int | None = Field(default=None, ge=1)


OrderStatusValue = Literal[
    "pending", "confirmed", "preparing", "ready", "delivering",
    "delivered", "cancelled", "refused",
]
PaymentStatusValue = Literal["unpaid", "paid", "refunded"]


class AdminOrderUpdate(BaseModel):
    customer_name: str = Field(..., min_length=2, max_length=200)
    customer_phone: str = Field(..., min_length=8, max_length=30)
    customer_email: str | None = Field(default=None, max_length=255)
    delivery_zone_id: int | None = Field(default=None, gt=0)
    delivery_address: str | None = Field(default=None, max_length=500)
    items: list[OrderItemRequest] | None = Field(default=None, min_length=1)
    desired_date: datetime | None = None
    notes: str | None = Field(default=None, max_length=1000)
    internal_notes: str | None = Field(default=None, max_length=2000)
    status: OrderStatusValue = "pending"
    payment_status: PaymentStatusValue = "unpaid"
    version: int | None = Field(default=None, ge=1)
    idempotency_key: str | None = Field(default=None, max_length=64)

    @field_validator("customer_name", "customer_phone")
    @classmethod
    def validate_order_contact(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Ce champ obligatoire ne peut pas être vide.")
        return value

    @field_validator("customer_phone")
    @classmethod
    def validate_order_phone(cls, value: str) -> str:
        if sum(character.isdigit() for character in value) < 8:
            raise ValueError("Numéro de téléphone invalide.")
        return value


# ---------------------------------------------------------------------------
# Dashboard stats
# ---------------------------------------------------------------------------


class DashboardStats(BaseModel):
    orders_pending: int
    orders_confirmed: int
    orders_preparing: int
    orders_ready: int
    quote_requests_new: int
    products_unavailable: int
    contact_requests_new: int


# ---------------------------------------------------------------------------
# Paramètres
# ---------------------------------------------------------------------------


class SettingUpdate(BaseModel):
    value: str | None = None


QuoteStatusValue = Literal["new", "processing", "sent", "accepted", "refused", "closed"]
ContactStatusValue = Literal["new", "read", "replied", "archived"]


class QuoteRequestUpdate(BaseModel):
    status: QuoteStatusValue
    internal_notes: str | None = Field(default=None, max_length=2000)


class ContactRequestUpdate(BaseModel):
    status: ContactStatusValue
