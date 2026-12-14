"""Schémas Pydantic v2 pour la création et la lecture des commandes."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator


# ---------------------------------------------------------------------------
# Requête de création de commande (client → serveur)
# ---------------------------------------------------------------------------


class OrderItemRequest(BaseModel):
    variant_id: str = Field(..., description="public_id de la variante")
    quantity: int = Field(..., ge=1, le=100)


class Point(BaseModel):
    latitude: float = Field(ge=-90, le=90, allow_inf_nan=False, strict=True)
    longitude: float = Field(ge=-180, le=180, allow_inf_nan=False, strict=True)


class DeliveryInput(BaseModel):
    @model_validator(mode="before")
    @classmethod
    def reject_geo_fee(cls, data):
        # Legacy clients send an ignored fee. GPS checkout only accepts expectations.
        if isinstance(data, dict) and data.get("point") is not None and "delivery_fee" in data:
            raise ValueError("Le tarif de livraison est calculé par le serveur.")
        return data


class OrderPreviewRequest(DeliveryInput):
    point: Point | None = None
    fulfillment_method: Literal["delivery", "pickup"] | None = None
    items: list[OrderItemRequest] = Field(min_length=1)
    delivery_zone_id: int | None = None


class OrderPreviewResponse(BaseModel):
    subtotal: Decimal
    delivery_fee: Decimal
    total: Decimal
    earliest_date: date


class OrderCreateRequest(DeliveryInput):
    point: Point | None = None
    delivery_instructions: str | None = Field(None, max_length=300)
    expected_total: Decimal | None = Field(None, ge=0)
    expected_fee: Decimal | None = Field(None, ge=0)
    # Coordonnées client
    customer_name: str = Field(..., min_length=2, max_length=200)
    customer_phone: str = Field(..., min_length=8, max_length=30)
    customer_email: str | None = Field(default=None)

    # Livraison
    fulfillment_method: Literal["delivery", "pickup"] | None = None
    delivery_zone_id: int | None = None
    delivery_address: str | None = Field(default=None, max_length=500)

    # Commande
    items: list[OrderItemRequest] = Field(..., min_length=1)
    desired_date: datetime | date | None = None
    notes: str | None = Field(default=None, max_length=1000)
    idempotency_key: str | None = Field(default=None, max_length=64)

    @field_validator("desired_date", mode="before")
    @classmethod
    def parse_calendar_date(cls, value):
        if isinstance(value, str) and len(value) == 10:
            try:
                return date.fromisoformat(value)
            except ValueError as exc:
                raise ValueError("Choisissez une date de livraison valide.") from exc
        return value

    @field_validator("customer_phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        digits = "".join(c for c in v if c.isdigit())
        if len(digits) < 8:
            raise ValueError("Numéro de téléphone invalide")
        return v.strip()


# ---------------------------------------------------------------------------
# Réponse de confirmation
# ---------------------------------------------------------------------------


class OrderItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_name: str
    variant_name: str
    unit: str
    quantity: int
    unit_price: Decimal
    line_total: Decimal


class OrderResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_number: str
    status: str
    subtotal: Decimal
    delivery_fee: Decimal
    total: Decimal
    created_at: datetime
    items: list[OrderItemResponse] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Schémas pour les demandes de devis
# ---------------------------------------------------------------------------


class QuoteRequestCreate(BaseModel):
    contact_name: str = Field(..., min_length=2, max_length=200)
    contact_phone: str = Field(..., min_length=8, max_length=30)
    contact_email: str | None = None

    event_type: str = Field(..., min_length=2, max_length=100)
    event_date: datetime | None = None
    guest_count: int | None = Field(default=None, ge=1, le=10000)
    location: str | None = Field(default=None, max_length=300)
    budget_indication: str | None = Field(default=None, max_length=100)
    products_requested: str | None = Field(default=None, max_length=2000)
    message: str | None = Field(default=None, max_length=2000)


class QuoteRequestResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    public_id: str
    status: str
    contact_name: str
    event_type: str
    created_at: datetime


# ---------------------------------------------------------------------------
# Contact
# ---------------------------------------------------------------------------


class ContactRequestCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=200)
    contact_phone: str | None = Field(default=None, max_length=30)
    contact_email: str | None = None
    message: str = Field(..., min_length=5, max_length=2000)

    @field_validator("contact_email", "contact_phone")
    @classmethod
    def at_least_one_contact(cls, v: str | None) -> str | None:
        return v  # validation croisée dans le validator model


    @classmethod
    def model_validate_contact(cls, values: dict) -> dict:
        if not values.get("contact_phone") and not values.get("contact_email"):
            raise ValueError("Un moyen de contact (téléphone ou e-mail) est requis.")
        return values


class ContactRequestResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    status: str
    created_at: datetime
