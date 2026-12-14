"""Router public — Commandes, Devis, Contact et Zones de livraison."""

from __future__ import annotations

from datetime import UTC, datetime
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, HTTPException, status
import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from fastapi.responses import FileResponse
from app.services import delivery
from app.schemas.orders import Point
from app.db.session import get_db
from app.models import ContactRequest, DeliveryZone, Order, QuoteRequest
from app.schemas.orders import (
    ContactRequestCreate,
    ContactRequestResponse,
    OrderCreateRequest,
    OrderPreviewRequest,
    OrderPreviewResponse,
    OrderResponse,
    QuoteRequestCreate,
    QuoteRequestResponse,
)
from app.services.order import OrderReplayError, OrderService
from app.services.fulfillment import earliest_order_date
from app.services.pricing import PricingError, PricingService

router = APIRouter(tags=["Commandes et demandes publiques"])


@router.get("/delivery/settings")
async def get_delivery_settings(db: AsyncSession = Depends(get_db)):
    return await delivery.settings(db)


@router.get("/delivery/boundary")
async def get_boundary():
    return FileResponse(delivery.BOUNDARY, media_type="application/geo+json",
                        headers={"Cache-Control": "public, max-age=86400"})


@router.post("/delivery/quote")
async def delivery_quote(point: Point, db: AsyncSession = Depends(get_db)):
    config = await delivery.settings(db)
    if not config or not config.enabled:
        raise HTTPException(400, "Livraison indisponible.")
    try:
        return delivery.quote(point, config)
    except PricingError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.post("/delivery/reverse")
async def reverse_delivery_address(point: Point):
    params = urlencode({
        "format": "jsonv2",
        "lat": str(point.latitude),
        "lon": str(point.longitude),
        "accept-language": "fr",
        "zoom": "18",
        "addressdetails": "1",
    })
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            response = await client.get(
                f"https://nominatim.openstreetmap.org/reverse?{params}",
                headers={"User-Agent": "MaisonYemma/1.0"},
            )
            response.raise_for_status()
            data = response.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, "Adresse indisponible. Déplacez le repère et réessayez.")
    display_name = data.get("display_name") if isinstance(data, dict) else None
    if not isinstance(display_name, str) or not display_name.strip():
        raise HTTPException(404, "Aucune adresse trouvée à cette position.")
    return {"address": display_name.strip()}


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


@router.post("/orders/preview", response_model=OrderPreviewResponse)
async def preview_order(payload: OrderPreviewRequest, db: AsyncSession = Depends(get_db)):
    try:
        calculation = await PricingService(db).calculate_order(payload.items, payload.delivery_zone_id)
        await delivery.apply_delivery(db, payload, calculation)
    except PricingError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return OrderPreviewResponse(
        subtotal=calculation["subtotal"],
        delivery_fee=calculation["delivery_fee"],
        total=calculation["total"],
        earliest_date=earliest_order_date(calculation["items"], datetime.now(UTC)),
    )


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
    except OrderReplayError as exc:
        await db.rollback()
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except PricingError as exc:
        await db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except Exception as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Erreur lors de la création de la commande.",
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
    order_phone = (
        order.customer_phone
        if order and order.customer_phone is not None
        else (order.customer.phone if order and order.customer else None)
    )
    if not order or order_phone != phone.strip():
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
