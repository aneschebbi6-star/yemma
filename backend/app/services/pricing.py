"""Service de calcul des prix — source de vérité côté serveur."""

from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import DeliveryZone, Product, ProductVariant
from app.schemas.orders import OrderItemRequest


class PricingError(Exception):
    pass


def discounted_unit_price(price: Decimal, discount_percent: Decimal) -> Decimal:
    return (price * (Decimal("100") - discount_percent) / Decimal("100")).quantize(
        Decimal("0.001"), rounding=ROUND_HALF_UP
    )


class PricingService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def calculate_order(
        self,
        items: list[OrderItemRequest],
        delivery_zone_id: int | None,
    ) -> dict:
        """
        Recalcule le montant complet d'une commande côté serveur.

        Retourne:
            {
                "items": [{"variant": ..., "product": ..., "quantity": int, "unit_price": Decimal, "line_total": Decimal}],
                "subtotal": Decimal,
                "delivery_fee": Decimal,
                "total": Decimal,
            }
        """
        resolved_items = []
        subtotal = Decimal("0")

        for item_req in items:
            variant = await self._get_variant(item_req.variant_id)

            if not variant:
                raise PricingError(f"Variante introuvable : {item_req.variant_id}")

            if not variant.is_available:
                raise PricingError(
                    f"La variante « {variant.name} » n'est pas disponible."
                )

            product = variant.product
            if not product or not product.is_published or not product.is_available:
                raise PricingError(
                    f"Le produit lié à la variante « {variant.name} » n'est pas disponible."
                )

            if variant.track_stock and variant.stock_quantity < item_req.quantity:
                raise PricingError(f"Stock insuffisant pour la variante « {variant.display_name} ».")

            unit_price = discounted_unit_price(
                variant.price, product.discount_percent or Decimal("0")
            )
            line_total = unit_price * item_req.quantity
            subtotal += line_total

            resolved_items.append(
                {
                    "variant": variant,
                    "product": product,
                    "quantity": item_req.quantity,
                    "unit_price": unit_price,
                    "line_total": line_total,
                }
            )

        # Frais de livraison
        delivery_fee = Decimal("0")
        delivery_zone = None
        if delivery_zone_id is not None:
            delivery_zone = await self._get_delivery_zone(delivery_zone_id)
            if delivery_zone is None or not delivery_zone.is_active:
                raise PricingError("La zone de livraison sélectionnée est introuvable ou inactive.")
            delivery_fee = delivery_zone.fee
            if delivery_zone.minimum_order and subtotal < delivery_zone.minimum_order:
                raise PricingError(
                    f"Montant minimum pour cette zone : {delivery_zone.minimum_order} TND"
                )

        total = subtotal + delivery_fee

        return {
            "items": resolved_items,
            "subtotal": subtotal,
            "delivery_fee": delivery_fee,
            "total": total,
            "delivery_zone": delivery_zone,
        }

    async def _get_variant(self, public_id: str) -> ProductVariant | None:
        result = await self.db.execute(
            select(ProductVariant)
            .where(ProductVariant.public_id == public_id)
            .options(selectinload(ProductVariant.product))
            .execution_options(populate_existing=True)
        )
        return result.scalar_one_or_none()

    async def _get_delivery_zone(self, zone_id: int) -> DeliveryZone | None:
        result = await self.db.execute(
            select(DeliveryZone).where(DeliveryZone.id == zone_id)
        )
        return result.scalar_one_or_none()
