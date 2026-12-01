"""Router public — Commandes, Devis, Contact et Zones de livraison."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.session import get_db
from app.models import ContactRequest, DeliveryZone, Order, QuoteRequest
from app.schemas.orders import (
    ContactRequestCreate,
    ContactRequestResponse,
    OrderCreateRequest,
    OrderResponse,
    QuoteRequestCreate,
    QuoteRequestResponse,
)
from app.services.order import OrderService
from app.services.pricing import PricingError

router = APIRouter(tags=["Commandes et demandes publiques"])


@router.get("/delivery-zones", response_model=list[dict])
async def list_delivery_zones(db: AsyncSession = Depends(get_db)):
    """Lister les zones de livraison actives avec leurs frais."""
    res = await db.execute(
        select(DeliveryZone).where(DeliveryZone.is_active == True).order_by(DeliveryZone.name)
    )
    zones = res.scalars().all()
    return [
        {
            "id": z.id,
            "name": z.name,
            "fee": float(z.fee),
            "minimum_order": float(z.minimum_order) if z.minimum_order else None,
        }
        for z in zones
    ]


@router.post("/orders", response_model=OrderResponse, status_code=status.HTTP_201_CREATED)
async def create_order(
    payload: OrderCreateRequest,
    db: AsyncSession = Depends(get_db),
):
    """Créer une commande avec recalcul serveur complet des prix et frais."""
    service = OrderService(db)
    try:
        order = await service.create_order(payload)
        await db.commit()
        # Recharger les items pour la réponse
        res = await db.execute(
            select(Order).where(Order.id == order.id).options(selectinload(Order.items))
        )
        return res.scalar_one()
    except PricingError as exc:
        await db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except Exception as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erreur lors de la création de la commande : {str(exc)}",
        )


@router.get("/orders/{order_number}", response_model=OrderResponse)
async def get_order_by_number(
    order_number: str,
    phone: str,
    db: AsyncSession = Depends(get_db),
):
    """
    Consultation contrôlée d'une commande par numéro et numéro de téléphone associé
    afin d'empêcher les accès non autorisés aux données privées.
    """
    res = await db.execute(
        select(Order)
        .where(Order.order_number == order_number)
        .options(selectinload(Order.items), selectinload(Order.customer))
    )
    order = res.scalar_one_or_none()
    if not order or not order.customer or order.customer.phone != phone.strip():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Commande introuvable.")
    return order


@router.post("/quote-requests", response_model=QuoteRequestResponse, status_code=status.HTTP_201_CREATED)
async def create_quote_request(
    payload: QuoteRequestCreate,
    db: AsyncSession = Depends(get_db),
):
    """Soumettre une demande de devis traiteur événementiel."""
    quote = QuoteRequest(
        contact_name=payload.contact_name,
        contact_phone=payload.contact_phone,
        contact_email=payload.contact_email,
        event_type=payload.event_type,
        event_date=payload.event_date,
        guest_count=payload.guest_count,
        location=payload.location,
        budget_indication=payload.budget_indication,
        products_requested=payload.products_requested,
        message=payload.message,
    )
    db.add(quote)
    await db.commit()
    await db.refresh(quote)
    return quote


@router.post("/contact", response_model=ContactRequestResponse, status_code=status.HTTP_201_CREATED)
async def create_contact_request(
    payload: ContactRequestCreate,
    db: AsyncSession = Depends(get_db),
):
    """Soumettre un message de contact."""
    if not payload.contact_phone and not payload.contact_email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Veuillez fournir un numéro de téléphone ou une adresse email.",
        )
    contact = ContactRequest(
        name=payload.name,
        contact_phone=payload.contact_phone,
        contact_email=payload.contact_email,
        message=payload.message,
    )
    db.add(contact)
    await db.commit()
    await db.refresh(contact)
    return contact
