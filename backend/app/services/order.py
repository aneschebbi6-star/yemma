"""Service de création et gestion des commandes."""

from __future__ import annotations

import hashlib
import json
import random
import string
from datetime import UTC, datetime

from sqlalchemy import select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Customer, Order, OrderItem, OrderStatus, Product, ProductVariant
from app.models.models import DeletedOrderKey
from app.schemas.orders import OrderCreateRequest
from app.services.delivery import apply_delivery
from app.services.fulfillment import delivery_address, earliest_order_date, validate_order_date
from app.services.pricing import PricingError, PricingService


def generate_order_number() -> str:
    """Génère un numéro de commande unique : YM-YYYYMMDD-XXXX."""
    today = datetime.now(UTC).strftime("%Y%m%d")
    suffix = "".join(random.choices(string.ascii_uppercase + string.digits, k=4))
    return f"YM-{today}-{suffix}"


class OrderReplayError(Exception):
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code


class OrderService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.pricing = PricingService(db)

    async def create_order(
        self,
        request: OrderCreateRequest,
        *,
        reserve_stock: bool = True,
        channel: str = "public",
        order_status: str = OrderStatus.pending,
        payment_status: str = "unpaid",
        internal_notes: str | None = None,
    ) -> Order:
        key = request.idempotency_key
        fingerprint = None
        if key:
            data = request.model_dump(mode="json", exclude={"idempotency_key"})
            for field in ("point", "delivery_instructions", "expected_fee", "expected_total"):
                if data[field] is None:
                    data.pop(field)
            if request.fulfillment_method is None:
                data.pop("fulfillment_method", None)
            fingerprint = hashlib.sha256(json.dumps(
                [channel, data, reserve_stock, order_status, payment_status, internal_notes],
                sort_keys=True, ensure_ascii=False,
            ).encode()).hexdigest()
            if self.db.get_bind().dialect.name == "postgresql":
                # Serialize the same key before reading stock, including carts with no shared products.
                lock_id = int.from_bytes(hashlib.sha256(key.encode()).digest()[:8], "big", signed=True)
                await self.db.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": lock_id})
            existing = await self._replay(key, fingerprint)
            if existing is not None:
                return existing

        if not key or self.db.get_bind().dialect.name != "postgresql":
            return await self._insert_order(
                request, reserve_stock, fingerprint, order_status, payment_status, internal_notes,
                validate_fulfillment=channel == "public",
            )

        try:
            async with self.db.begin_nested():
                return await self._insert_order(
                    request, reserve_stock, fingerprint, order_status, payment_status, internal_notes,
                    validate_fulfillment=channel == "public",
                )
        except IntegrityError:
            # The savepoint has already rolled back both the stock and the new rows.
            if key and (existing := await self._replay(key, fingerprint)) is not None:
                return existing
            raise

    async def _replay(self, key: str, fingerprint: str | None) -> Order | None:
        order = await self.db.scalar(select(Order).where(Order.idempotency_key == key))
        if order is None and await self.db.get(DeletedOrderKey, key) is not None:
            raise OrderReplayError(410, "Cette tentative correspond à une commande supprimée.")
        if order is not None and order.idempotency_fingerprint != fingerprint:
            raise OrderReplayError(409, "Cette clé est déjà associée à une autre soumission ou à une ancienne commande.")
        return order

    async def _insert_order(
        self, request: OrderCreateRequest, reserve_stock: bool, fingerprint: str | None,
        order_status: str, payment_status: str, internal_notes: str | None,
        *, validate_fulfillment: bool,
    ) -> Order:
        # Lock in product order before reading prices and stock, as in product management.
        variants = select(ProductVariant.product_id).where(
            ProductVariant.public_id.in_({item.variant_id for item in request.items})
        )
        await self.db.execute(
            select(Product.id)
            .where(Product.id.in_(variants))
            .order_by(Product.id)
            .with_for_update()
        )
        address = delivery_address(request) if validate_fulfillment else request.delivery_address
        calculation = await self.pricing.calculate_order(request.items, request.delivery_zone_id)
        desired_date = request.desired_date
        if validate_fulfillment:
            await apply_delivery(self.db, request, calculation)
            now = datetime.now(UTC)
            earliest = earliest_order_date(calculation["items"], now)
            desired_date = validate_order_date(desired_date, earliest, now)

        if reserve_stock:
            for item_data in calculation["items"]:
                variant = item_data["variant"]
                if not variant.track_stock:
                    continue
                result = await self.db.execute(
                    update(ProductVariant)
                    .where(
                        ProductVariant.id == variant.id,
                        ProductVariant.is_available.is_(True),
                        ProductVariant.track_stock.is_(True),
                        ProductVariant.stock_quantity >= item_data["quantity"],
                    )
                    .values(
                        stock_quantity=ProductVariant.stock_quantity - item_data["quantity"]
                    )
                    .execution_options(synchronize_session=False)
                )
                if result.rowcount != 1:
                    raise PricingError(
                        f"Stock insuffisant pour la variante « {variant.name} »."
                    )

        # 2. Client (correspondance unique tolérante aux doublons existants)
        normalized_name = request.customer_name.strip()
        normalized_phone = request.customer_phone.strip()
        normalized_email = request.customer_email.strip() if request.customer_email else None
        customer = await self._get_or_create_customer(
            name=normalized_name,
            phone=normalized_phone,
            email=normalized_email,
        )

        # 3. Commande avec snapshot figé des coordonnées client
        order = Order(
            order_number=generate_order_number(),
            customer_id=customer.id,
            customer_name=normalized_name,
            customer_phone=normalized_phone,
            customer_email=normalized_email,
            delivery_zone_id=request.delivery_zone_id,
            delivery_address=address,
            fulfillment_method=request.fulfillment_method,
            delivery_latitude=request.point.latitude if request.point else None,
            delivery_longitude=request.point.longitude if request.point else None,
            delivery_distance_km=calculation.get("distance"),
            delivery_instructions=request.delivery_instructions,
            subtotal=calculation["subtotal"],
            delivery_fee=calculation["delivery_fee"],
            total=calculation["total"],
            status=order_status,
            payment_status=payment_status,
            internal_notes=internal_notes,
            desired_date=desired_date,
            notes=request.notes,
            idempotency_key=request.idempotency_key,
            idempotency_fingerprint=fingerprint,
            version=1,
        )
        self.db.add(order)
        await self.db.flush()  # obtenir order.id

        # 4. Lignes de commande avec snapshots de prix et quantité réservée
        for item_data in calculation["items"]:
            variant = item_data["variant"]
            product = item_data["product"]
            reserved_qty = item_data["quantity"] if (reserve_stock and variant.track_stock) else 0
            order_item = OrderItem(
                order_id=order.id,
                product_id=product.id,
                variant_id=variant.id,
                product_name=product.name,
                variant_name=variant.display_name,
                unit=variant.unit,
                quantity=item_data["quantity"],
                reserved_stock_quantity=reserved_qty,
                unit_price=item_data["unit_price"],
                line_total=item_data["line_total"],
            )
            self.db.add(order_item)

        await self.db.flush()
        return order

    async def _get_or_create_customer(
        self, name: str, phone: str, email: str | None
    ) -> Customer:
        normalized_phone = phone.strip()
        result = await self.db.execute(
            select(Customer)
            .where(Customer.phone == normalized_phone)
            .order_by(Customer.id.asc())
            .limit(1)
        )
        customer = result.scalars().first()

        if customer is None:
            customer = Customer(name=name, phone=normalized_phone, email=email)
            self.db.add(customer)
            await self.db.flush()

        return customer
