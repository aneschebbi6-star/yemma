"""Service de création et gestion des commandes."""

from __future__ import annotations

import random
import string
from datetime import UTC, datetime

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Customer, Order, OrderItem, OrderStatus, Product, ProductVariant
from app.schemas.orders import OrderCreateRequest
from app.services.pricing import PricingError, PricingService


def generate_order_number() -> str:
    """Génère un numéro de commande unique : YM-YYYYMMDD-XXXX."""
    today = datetime.now(UTC).strftime("%Y%m%d")
    suffix = "".join(random.choices(string.ascii_uppercase + string.digits, k=4))
    return f"YM-{today}-{suffix}"


class OrderService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.pricing = PricingService(db)

    async def create_order(self, request: OrderCreateRequest) -> Order:
        # 1. Calcul côté serveur (source de vérité)
        calculation = await self.pricing.calculate_order(
            request.items, request.delivery_zone_id
        )

        product_ids = {item["product"].id for item in calculation["items"]}
        locked_products = await self.db.execute(
            select(Product)
            .where(Product.id.in_(product_ids))
            .order_by(Product.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        current_products = locked_products.scalars().all()
        if len(current_products) != len(product_ids):
            raise PricingError("Un produit de la commande n'est plus disponible.")
        if any(not product.is_published or not product.is_available for product in current_products):
            raise PricingError("Un produit de la commande n'est plus disponible.")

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

        # 2. Client (upsert simple sur le numéro de téléphone)
        customer = await self._get_or_create_customer(
            name=request.customer_name,
            phone=request.customer_phone,
            email=request.customer_email,
        )

        # 3. Commande
        order = Order(
            order_number=generate_order_number(),
            customer_id=customer.id,
            delivery_zone_id=request.delivery_zone_id,
            delivery_address=request.delivery_address,
            subtotal=calculation["subtotal"],
            delivery_fee=calculation["delivery_fee"],
            total=calculation["total"],
            status=OrderStatus.pending,
            desired_date=request.desired_date,
            notes=request.notes,
        )
        self.db.add(order)
        await self.db.flush()  # obtenir order.id

        # 4. Lignes de commande avec snapshots de prix
        for item_data in calculation["items"]:
            variant = item_data["variant"]
            product = item_data["product"]
            order_item = OrderItem(
                order_id=order.id,
                product_id=product.id,
                variant_id=variant.id,
                product_name=product.name,
                variant_name=variant.name,
                unit=variant.unit,
                quantity=item_data["quantity"],
                unit_price=item_data["unit_price"],
                line_total=item_data["line_total"],
            )
            self.db.add(order_item)

        await self.db.flush()
        return order

    async def _get_or_create_customer(
        self, name: str, phone: str, email: str | None
    ) -> Customer:
        from sqlalchemy import select

        result = await self.db.execute(
            select(Customer).where(Customer.phone == phone.strip())
        )
        customer = result.scalar_one_or_none()

        if customer:
            # Mise à jour du nom et e-mail si fournis
            customer.name = name
            if email:
                customer.email = email
        else:
            customer = Customer(name=name, phone=phone.strip(), email=email)
            self.db.add(customer)
            await self.db.flush()

        return customer
