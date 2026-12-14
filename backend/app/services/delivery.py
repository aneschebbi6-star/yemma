"""Local Grand Tunis eligibility and server-side delivery quotes."""
import json
from decimal import Decimal, ROUND_CEILING
from functools import lru_cache
from math import asin, cos, radians, sin, sqrt
from pathlib import Path

from pydantic import BaseModel, Field, model_validator
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import DeliverySettings
from app.schemas.orders import Point, OrderCreateRequest, OrderPreviewRequest
from app.services.pricing import PricingError

BOUNDARY = Path(__file__).with_name("grand-tunis.geojson")


@lru_cache(maxsize=1)
def polygons():
    result = []
    for feature in json.loads(BOUNDARY.read_text(encoding="utf8"))["features"]:
        geometry = feature["geometry"]
        coords = geometry["coordinates"]
        result.extend([coords] if geometry["type"] == "Polygon" else coords)
    return result


def in_ring(point: Point, ring) -> bool:
    x, y = point.longitude, point.latitude
    inside = False
    a, b = ring[-1]
    for c, d in ring:
        if (min(a, c) <= x <= max(a, c) and min(b, d) <= y <= max(b, d)
                and abs((x-a)*(d-b) - (y-b)*(c-a)) < 1e-14):
            return True
        if (b > y) != (d > y) and x < (c-a)*(y-b)/(d-b) + a:
            inside = not inside
        a, b = c, d
    return inside


def eligible(point: Point) -> bool:
    return any(in_ring(point, outer) and not any(in_ring(point, h) for h in holes)
               for outer, *holes in polygons())


class Settings(BaseModel):
    origin: Point = Point(latitude=36.8644, longitude=10.117563)
    address: str = Field("OLA ENERGY M’Nihla", min_length=2, max_length=200)
    hours: str = Field("", max_length=200)
    enabled: bool = True
    pickup: bool = True
    minimum: Decimal = Field(Decimal("5"), ge=5, le=12, decimal_places=3)
    maximum: Decimal = Field(Decimal("12"), ge=5, le=12, decimal_places=3)
    included: Decimal = Field(Decimal("3"), ge=0, le=100)
    rate: Decimal = Field(Decimal("0.5"), ge=0, le=12, decimal_places=3)
    factor: Decimal = Field(Decimal("1.30"), ge=1, le=5)
    step: Decimal = Field(Decimal("0.5"), ge=Decimal("0.001"), le=1, decimal_places=3)
    minimum_order: Decimal = Field(Decimal("0"), ge=0, le=99999, decimal_places=3)

    @model_validator(mode="after")
    def check(self):
        if self.minimum > self.maximum or not self.address.strip() or not eligible(self.origin):
            raise ValueError("Vérifiez les tarifs et l’adresse du local dans le Grand Tunis.")
        return self


async def settings(db: AsyncSession, lock=False):
    row = await db.get(DeliverySettings, 1, with_for_update={"read": True} if lock else None)
    return Settings(**row.config) if row else None


def fee(distance: Decimal, config: Settings):
    raw = config.minimum + max(0, distance - config.included) * config.rate
    rounded = (raw / config.step).to_integral_value(rounding=ROUND_CEILING) * config.step
    return min(config.maximum, rounded)


def quote(point: Point, config: Settings):
    if not eligible(point):
        raise PricingError("Livraison limitée au Grand Tunis. Choisissez une autre adresse ou le retrait si disponible.")
    origin = config.origin
    a, b = radians(origin.latitude), radians(point.latitude)
    h = sin((b-a)/2)**2 + cos(a)*cos(b)*sin(radians(point.longitude-origin.longitude)/2)**2
    direct = Decimal(str(12742 * asin(sqrt(min(1, h)))))
    distance = direct * config.factor
    return {"direct": round(direct, 3), "distance": round(distance, 3), "fee": fee(distance, config)}


async def apply_delivery(db: AsyncSession, payload: OrderCreateRequest | OrderPreviewRequest, calculation: dict):
    final = isinstance(payload, OrderCreateRequest)
    config = await settings(db, lock=final)
    if config is None:
        if payload.point:
            raise PricingError("La livraison GPS est indisponible.")
        return
    if payload.delivery_zone_id is not None:
        raise PricingError("Veuillez sélectionner votre adresse sur la carte.")
    if payload.fulfillment_method == "delivery":
        if not config.enabled or not payload.point:
            raise PricingError("Livraison indisponible ou position manquante.")
        if calculation["subtotal"] < config.minimum_order:
            raise PricingError(f"Minimum de livraison : {config.minimum_order} DT.")
        result = quote(payload.point, config)
        calculation["distance"] = result["distance"]
        calculation["delivery_fee"] = result["fee"]
    elif not config.pickup or payload.point or (final and payload.delivery_instructions):
        raise PricingError("Retrait indisponible ou informations de livraison incompatibles.")
    calculation["total"] = calculation["subtotal"] + calculation["delivery_fee"]
    if final and (payload.point or payload.expected_total is not None or payload.expected_fee is not None):
        if payload.expected_fee != calculation["delivery_fee"] or payload.expected_total != calculation["total"]:
            raise PricingError("Le tarif a changé. Vérifiez le nouveau total et confirmez à nouveau.")
