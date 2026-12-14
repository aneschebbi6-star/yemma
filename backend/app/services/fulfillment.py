"""Validation des dates et du mode de remise pour le checkout public."""

from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from app.schemas.orders import OrderCreateRequest
from app.services.pricing import PricingError

TUNIS = ZoneInfo("Africa/Tunis")


def earliest_order_date(items: list[dict], now: datetime) -> date:
    delay = max((item["product"].preorder_delay_days or 0 for item in items), default=0)
    return now.astimezone(TUNIS).date() + timedelta(days=max(0, delay))


def delivery_address(request: OrderCreateRequest) -> str | None:
    address = (request.delivery_address or "").strip()
    if request.point:
        if request.fulfillment_method != "delivery" or not address:
            raise PricingError("Indiquez une adresse de livraison et une position.")
        return address
    has_zone = request.delivery_zone_id is not None
    if request.fulfillment_method == "pickup" and (has_zone or address):
        raise PricingError("Pour un retrait, retirez la zone et l’adresse de livraison.")
    if request.fulfillment_method == "delivery" or has_zone or address:
        if not has_zone or request.delivery_zone_id <= 0:
            raise PricingError("Sélectionnez une zone de livraison valide.")
        if not address:
            raise PricingError("Indiquez l’adresse de livraison.")
    return address or None


def validate_order_date(
    requested: date | datetime | None, earliest: date, now: datetime,
) -> datetime | None:
    if requested is None:
        return None
    if isinstance(requested, datetime):
        local = requested.astimezone(TUNIS) if requested.tzinfo else requested.replace(tzinfo=TUNIS)
        if local < now.astimezone(TUNIS):
            raise PricingError("La date ou l’heure souhaitée est déjà passée (heure de Tunis).")
    else:
        local = datetime.combine(requested, time.min, tzinfo=TUNIS)
        if requested < now.astimezone(TUNIS).date():
            raise PricingError("La date souhaitée est déjà passée (heure de Tunis).")
    if local.date() < earliest:
        raise PricingError(f"Première date disponible : le {earliest:%d/%m/%Y} (heure de Tunis).")
    return local.astimezone(UTC)
