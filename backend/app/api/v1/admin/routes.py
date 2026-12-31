"""Router d'administration : Auth, Dashboard, Produits, Catégories, Commandes, Devis, Paramètres."""

from __future__ import annotations

import secrets
from collections import Counter
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import case, delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import defer, selectinload

from app.core.config import get_settings
from app.core.deps import CSRF_COOKIE, SESSION_COOKIE, csrf_token, get_current_admin, require_admin_csrf, require_admin_origin, session_digest
from app.core import rate_limit
from starlette.concurrency import run_in_threadpool
from app.core.security import hash_password, verify_password
from app.db.session import get_db
from app.models import (
    AdminUser,
    Category,
    ContactRequest,
    ContactStatus,
    Customer,
    DeliveryZone,
    Order,
    OrderItem,
    OrderStatus,
    Product,
    ProductImage,
    ProductVariant,
    QuoteRequest,
    QuoteStatus,
    SiteSetting,
)
from app.schemas.admin import (
    CategoryCreate,
    CategoryUpdate,
    ContactRequestUpdate,
    DashboardStats,
    AdminOrderUpdate,
    LoginRequest,
    OrderStatusUpdate,
    ProductCreate,
    ProductUpdate,
    ProductVariantCreate,
    QuoteRequestUpdate,
    SettingUpdate,
)
from app.models.models import DeliverySettings
from app.services import delivery
from app.schemas.orders import OrderCreateRequest, Point
from app.models.models import AdminSession, DeletedOrderKey
from app.models.accounting import Document, Movement, Sale
from app.services import accounting
from app.services.order import OrderReplayError, OrderService
from app.services.pricing import PricingError, PricingService

router = APIRouter(prefix="/admin", tags=["Administration"])
RESTOCK_STATUSES = {"cancelled", "refused"}
ALLOWED_ORDER_TRANSITIONS: dict[str, set[str]] = {
    "pending": {"pending", "confirmed", "preparing", "ready", "delivering", "delivered", "cancelled", "refused"},
    "confirmed": {"confirmed", "preparing", "ready", "delivering", "delivered", "cancelled", "refused"},
    "preparing": {"preparing", "ready", "delivering", "delivered", "cancelled"},
    "ready": {"ready", "delivering", "delivered", "cancelled"},
    "delivering": {"delivering", "delivered", "cancelled"},
    "delivered": {"delivered"},
    "cancelled": {"cancelled", "confirmed"},
    "refused": {"refused"},
}


def _order_reserves_stock(order_status: str) -> bool:
    return order_status not in RESTOCK_STATUSES


def _validate_status_transition(current_status: str, new_status: str) -> None:
    if new_status != current_status and new_status not in ALLOWED_ORDER_TRANSITIONS.get(
        current_status, set()
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Transition de statut non autorisée ({current_status} → {new_status}).",
        )


def _check_order_version(order: Order, expected_version: int | None) -> None:
    if expected_version is not None and expected_version != order.version:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cette commande a été modifiée par un autre administrateur. Rechargez la liste avant d’enregistrer.",
        )


async def _adjust_order_stock(
    db: AsyncSession,
    items: list[OrderItem] | list[dict],
    *,
    restore: bool,
) -> None:
    quantities: Counter[int] = Counter()
    for item in items:
        if isinstance(item, OrderItem):
            if item.variant_id is None:
                continue
            if restore:
                if item.reserved_stock_quantity > 0:
                    quantities[item.variant_id] += item.reserved_stock_quantity
            else:
                if item.reserved_stock_quantity == 0:
                    quantities[item.variant_id] += item.quantity
        else:
            variant_id = item["variant"].id
            if variant_id is not None:
                quantities[variant_id] += item["quantity"]

    if not quantities:
        return

    result = await db.execute(
        select(ProductVariant)
        .where(ProductVariant.id.in_(quantities))
        .with_for_update()
    )
    variants = {variant.id: variant for variant in result.scalars().all()}
    reserved_variants: set[int] = set()

    for variant_id, quantity in quantities.items():
        variant = variants.get(variant_id)
        if variant is None:
            continue
        if not restore and not variant.track_stock:
            continue

        statement = update(ProductVariant).where(ProductVariant.id == variant_id)
        if restore:
            statement = statement.values(
                stock_quantity=ProductVariant.stock_quantity + quantity
            )
        else:
            statement = (
                statement.where(
                    ProductVariant.is_available.is_(True),
                    ProductVariant.track_stock.is_(True),
                    ProductVariant.stock_quantity >= quantity,
                )
                .values(stock_quantity=ProductVariant.stock_quantity - quantity)
            )
        update_result = await db.execute(statement)
        if not restore and update_result.rowcount != 1:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Stock insuffisant pour la variante « {variant.name} ».",
            )
        reserved_variants.add(variant_id)

    for item in items:
        if isinstance(item, OrderItem):
            if item.variant_id in reserved_variants:
                item.reserved_stock_quantity = 0 if restore else item.quantity
        else:
            item["reserved_stock_quantity"] = (
                0 if restore else (item["quantity"] if item["variant"].id in reserved_variants else 0)
            )


async def _load_admin_order(
    db: AsyncSession, order_id: int, *, lock: bool = False, history_only: bool = False
) -> Order:
    statement = (
        select(Order)
        .where(Order.id == order_id)
        .options(
            selectinload(Order.items),
            selectinload(Order.customer),
            selectinload(Order.delivery_zone),
        )
    )
    if history_only:
        statement = statement.options(defer(Order.idempotency_fingerprint))
    if lock:
        statement = statement.with_for_update()
    result = await db.execute(statement)
    order = result.scalar_one_or_none()
    if order is None:
        raise HTTPException(status_code=404, detail="Commande introuvable.")
    return order


def _admin_order_payload(order: Order) -> dict:
    customer_name = order.customer_name or (order.customer.name if order.customer else None)
    customer_phone = order.customer_phone or (order.customer.phone if order.customer else None)
    customer_email = (
        order.customer_email
        if order.customer_name is not None
        else (order.customer.email if order.customer else None)
    )
    return {
        "id": order.id,
        "order_number": order.order_number,
        "version": order.version,
        "status": order.status,
        "payment_status": order.payment_status,
        "subtotal": float(order.subtotal),
        "delivery_fee": float(order.delivery_fee),
        "total": float(order.total),
        "delivery_zone_id": order.delivery_zone_id,
        "delivery_address": order.delivery_address,
        "delivery_latitude": order.delivery_latitude,
        "delivery_longitude": order.delivery_longitude,
        "delivery_distance_km": order.delivery_distance_km,
        "delivery_instructions": order.delivery_instructions,
        "fulfillment_method": order.fulfillment_method,
        "zone_name": order.delivery_zone.name if order.delivery_zone else None,
        "customer": {
            "id": order.customer.id if order.customer else 0,
            "name": customer_name,
            "phone": customer_phone,
            "email": customer_email,
        }
        if (customer_name or order.customer)
        else None,
        "items": [
            {
                "id": item.id,
                "product_id": item.product_id,
                "variant_id": item.variant_id,
                "product_name": item.product_name,
                "variant_name": item.variant_name,
                "unit": item.unit,
                "quantity": item.quantity,
                "unit_price": float(item.unit_price),
                "line_total": float(item.line_total),
            }
            for item in order.items
        ],
        "desired_date": order.desired_date,
        "notes": order.notes,
        "internal_notes": order.internal_notes,
        "created_at": order.created_at,
        "updated_at": order.updated_at,
    }


# --- AUTH ---

DUMMY_PASSWORD_HASH = hash_password(secrets.token_urlsafe(32))


@router.post("/auth/login")
async def login(payload: LoginRequest, request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    require_admin_origin(request)
    email = payload.email.strip().lower()
    rate_limit.reject_limited(rate_limit.limiter.retry_after("admin-account", email, 12))
    admin = await db.scalar(select(AdminUser).where(AdminUser.email == email))
    valid = await run_in_threadpool(
        verify_password, payload.password, admin.password_hash if admin else DUMMY_PASSWORD_HASH,
    )
    if not valid or not admin or not admin.is_active:
        rate_limit.enforce_limit("admin-account", email, 12, 900)
        raise HTTPException(401, "Identifiants incorrects.")

    settings = get_settings()
    lifetime = timedelta(minutes=settings.access_token_expire_minutes)
    now = datetime.now(UTC)
    await db.execute(delete(AdminSession).where(AdminSession.expires_at <= now))
    previous = request.cookies.get(SESSION_COOKIE)
    if previous:
        await db.execute(delete(AdminSession).where(AdminSession.digest == session_digest(previous)))
    token = secrets.token_urlsafe(32)
    db.add(AdminSession(digest=session_digest(token), admin_id=admin.id, expires_at=now + lifetime))
    await db.commit()
    cookie = dict(max_age=int(lifetime.total_seconds()), secure=settings.is_production, samesite="lax")
    response.delete_cookie(SESSION_COOKIE, path="/api", secure=settings.is_production, httponly=True)
    response.set_cookie(SESSION_COOKIE, token, httponly=True, path="/", **cookie)
    response.set_cookie(CSRF_COOKIE, csrf_token(token), path="/", **cookie)
    return {"authenticated": True}


@router.post("/auth/logout", status_code=204)
async def logout(request: Request, db: AsyncSession = Depends(get_db)):
    require_admin_origin(request)
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        require_admin_csrf(request, token)
        await db.execute(delete(AdminSession).where(AdminSession.digest == session_digest(token)))
        await db.commit()
    response = Response(status_code=204)
    secure = get_settings().is_production
    response.delete_cookie(SESSION_COOKIE, path="/api", secure=secure, httponly=True, samesite="lax")
    response.delete_cookie(SESSION_COOKIE, path="/", secure=secure, httponly=True, samesite="lax")
    response.delete_cookie(CSRF_COOKIE, path="/", secure=secure, samesite="lax")
    return response


@router.get("/auth/me")
async def get_me(admin: AdminUser = Depends(get_current_admin)):
    return {"id": admin.id, "email": admin.email, "full_name": admin.full_name}


# --- DASHBOARD STATS ---

@router.get("/dashboard", response_model=DashboardStats)
async def get_dashboard_stats(
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    p_cnt = await db.scalar(select(func.count(Order.id)).where(Order.status == OrderStatus.pending)) or 0
    c_cnt = await db.scalar(select(func.count(Order.id)).where(Order.status == OrderStatus.confirmed)) or 0
    prep_cnt = await db.scalar(select(func.count(Order.id)).where(Order.status == OrderStatus.preparing)) or 0
    r_cnt = await db.scalar(select(func.count(Order.id)).where(Order.status == OrderStatus.ready)) or 0
    q_cnt = await db.scalar(select(func.count(QuoteRequest.id)).where(QuoteRequest.status == QuoteStatus.new)) or 0
    unavail_cnt = await db.scalar(select(func.count(Product.id)).where(Product.is_available == False)) or 0
    ct_cnt = await db.scalar(select(func.count(ContactRequest.id)).where(ContactRequest.status == ContactStatus.new)) or 0

    return {
        "orders_pending": p_cnt,
        "orders_confirmed": c_cnt,
        "orders_preparing": prep_cnt,
        "orders_ready": r_cnt,
        "quote_requests_new": q_cnt,
        "products_unavailable": unavail_cnt,
        "contact_requests_new": ct_cnt,
    }


# --- PRODUITS ---

@router.get("/products")
async def admin_list_products(
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(Product)
        .options(selectinload(Product.images), selectinload(Product.variants), selectinload(Product.category))
        .order_by(Product.sort_order, Product.id.desc())
    )
    products = res.scalars().all()
    return [
        {
            "id": p.id,
            "public_id": p.public_id,
            "name": p.name,
            "slug": p.slug,
            "category_id": p.category_id,
            "category_name": p.category.name if p.category else None,
            "description": p.description,
            "is_published": p.is_published,
            "is_available": p.is_available,
            "sort_order": p.sort_order,
            "variants": [
                {
                    "id": v.id,
                    "public_id": v.public_id,
                    "name": v.name,
                    "filling": v.filling,
                    "price": float(v.price),
                    "unit": v.unit,
                    "is_available": v.is_available,
                }
                for v in p.variants
            ],
            "images": [{"id": img.id, "image_url": img.image_url, "alt_text": img.alt_text} for img in p.images],
        }
        for p in products
    ]


@router.post("/products", status_code=status.HTTP_201_CREATED)
async def admin_create_product(
    payload: ProductCreate,
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    product = Product(
        name=payload.name,
        slug=payload.slug,
        category_id=payload.category_id,
        description=payload.description,
        ingredients=payload.ingredients,
        allergens=payload.allergens,
        preorder_delay_days=payload.preorder_delay_days,
        is_published=payload.is_published,
        is_available=payload.is_available,
        sort_order=payload.sort_order,
    )
    db.add(product)
    await db.flush()

    for index, v in enumerate(payload.variants):
        variant = ProductVariant(
            product_id=product.id,
            name=v.name,
            price=v.price,
            unit=v.unit,
            is_available=v.is_available,
            is_default=index == 0,
            sort_order=index,
        )
        db.add(variant)

    await db.commit()
    return {"message": "Produit créé avec succès", "id": product.id, "slug": product.slug}


@router.patch("/products/{product_id}")
async def admin_update_product(
    product_id: int,
    payload: ProductUpdate,
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Product).where(Product.id == product_id))
    product = res.scalar_one_or_none()
    if not product:
        raise HTTPException(status_code=404, detail="Produit introuvable.")

    update_data = payload.model_dump(exclude_unset=True)
    for field, val in update_data.items():
        setattr(product, field, val)

    await db.commit()
    return {"message": "Produit mis à jour"}


# --- CATEGORIES ---

@router.get("/categories")
async def admin_list_categories(
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Category).order_by(Category.sort_order, Category.id))
    return res.scalars().all()


@router.post("/categories", status_code=status.HTTP_201_CREATED)
async def admin_create_category(
    payload: CategoryCreate,
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    cat = Category(
        name=payload.name,
        slug=payload.slug,
        description=payload.description,
        image_url=payload.image_url,
        is_active=payload.is_active,
        sort_order=payload.sort_order,
    )
    db.add(cat)
    await db.commit()
    return cat


@router.patch("/categories/{cat_id}")
async def admin_update_category(
    cat_id: int,
    payload: CategoryUpdate,
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Category).where(Category.id == cat_id))
    cat = res.scalar_one_or_none()
    if not cat:
        raise HTTPException(status_code=404, detail="Catégorie introuvable.")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(cat, field, val)
    await db.commit()
    return cat


# --- COMMANDES ---

@router.get("/orders")
async def admin_list_orders(
    status_filter: str | None = None,
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Order)
        .options(defer(Order.idempotency_fingerprint),
            selectinload(Order.items),
            selectinload(Order.customer),
            selectinload(Order.delivery_zone),)
        .order_by(Order.created_at.desc())
    )
    if status_filter:
        stmt = stmt.where(Order.status == status_filter)

    res = await db.execute(stmt)
    orders = res.scalars().all()
    config = await accounting.settings(db)
    links = {}
    if config and config.cutover and not await accounting.role_for(db, admin.id):
        links = {order_id: {"finance_sale_id": sale_id} for order_id, sale_id in
                 (await db.execute(select(Sale.order_id, Sale.id).where(Sale.order_id.is_not(None)))).all()}
    elif config and config.cutover:
        paid = select(Movement.sale_id, func.sum(Movement.amount * Movement.direction).label("net")).where(
            Movement.sale_id.is_not(None)).group_by(Movement.sale_id).subquery()
        docs = select(Document.sale_id, func.sum(case(
            (Document.kind == "credit", -Document.total), (Document.replacement.is_(True), Document.total), else_=0,
        )).label("delta")).where(Document.issued_on.is_not(None)).group_by(Document.sale_id).subquery()
        rows = await db.execute(select(Sale, func.coalesce(paid.c.net, 0), func.coalesce(docs.c.delta, 0))
                                .outerjoin(paid, paid.c.sale_id == Sale.id).outerjoin(docs, docs.c.sale_id == Sale.id)
                                .where(Sale.order_id.is_not(None)))
        for sale, net, delta in rows:
            base = sale.total if sale.opening_amount is None else sale.opening_amount
            due = 0 if sale.cancelled_on else max(0, base + delta)
            pending = bool(sale.legacy_status and sale.reviewed_on is None)
            links[sale.order_id] = {
                "finance_sale_id": sale.id,
                "finance_remaining": None if pending else accounting.money(max(0, due - net)),
                "finance_refund_due": None if pending else accounting.money(max(0, net - due)),
                "finance_payment": "history" if pending else "partial" if 0 < net < due else None,
            }
    return [{**_admin_order_payload(order), **links.get(order.id, {"finance_sale_id": None})} for order in orders]


@router.get("/orders/{order_id}")
async def admin_get_order(
    order_id: int,
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    return _admin_order_payload(await _load_admin_order(db, order_id, history_only=True))


@router.post("/orders", status_code=status.HTTP_201_CREATED)
async def admin_create_order(
    payload: AdminOrderUpdate,
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    config = await accounting.settings(db, lock=True)
    if config and config.cutover and payload.payment_status != "unpaid":
        accounting.conflict("Enregistrez le règlement dans Comptabilité après la création de la commande.")
    if payload.items is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Ajoutez au moins un article à la commande.",
        )
    create_payload = OrderCreateRequest(
        customer_name=payload.customer_name,
        customer_phone=payload.customer_phone,
        customer_email=payload.customer_email,
        delivery_zone_id=payload.delivery_zone_id,
        delivery_address=payload.delivery_address,
        items=payload.items,
        desired_date=payload.desired_date,
        notes=payload.notes,
        idempotency_key=payload.idempotency_key,
    )
    try:
        order = await OrderService(db).create_order(
            create_payload,
            reserve_stock=_order_reserves_stock(payload.status),
            channel="admin",
            order_status=payload.status,
            payment_status=payload.payment_status,
            internal_notes=payload.internal_notes,
        )
        if config and config.cutover:
            order = await _load_admin_order(db, order.id, lock=True)
            await accounting.update_order_sale(db, order, config, admin.id, None)
        await db.commit()
    except OrderReplayError as exc:
        await db.rollback()
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except PricingError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)
        ) from exc
    except Exception:
        await db.rollback()
        raise

    return _admin_order_payload(await _load_admin_order(db, order.id))


@router.put("/orders/{order_id}")
async def admin_replace_order(
    order_id: int,
    payload: AdminOrderUpdate,
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    config = await accounting.settings(db, lock=True)
    order = await _load_admin_order(db, order_id, lock=True)
    previous_status = order.status
    sale = await accounting.get_order_sale(db, order_id) if config and config.cutover else None
    _check_order_version(order, payload.version)
    if order.delivery_latitude is not None and (
        payload.delivery_zone_id is not None or payload.delivery_address != order.delivery_address
    ):
        raise HTTPException(400, "Une livraison GPS conserve son adresse et son tarif initial.")
    _validate_status_transition(order.status, payload.status)

    current_name = order.customer_name or (order.customer.name if order.customer else "")
    current_phone = order.customer_phone or (order.customer.phone if order.customer else "")
    current_email = (
        order.customer_email
        if order.customer_name is not None
        else (order.customer.email if order.customer else None)
    )
    normalized_name = payload.customer_name.strip()
    normalized_phone = payload.customer_phone.strip()
    normalized_email = payload.customer_email.strip() if payload.customer_email else None
    contact_changed = (
        current_name != normalized_name
        or current_phone != normalized_phone
        or current_email != normalized_email
    )

    requested_items = payload.items
    old_variant_ids = {item.variant_id for item in order.items if item.variant_id}
    old_variants_result = await db.execute(
        select(ProductVariant).where(ProductVariant.id.in_(old_variant_ids))
    ) if old_variant_ids else None
    old_variant_public_ids = {
        variant.id: variant.public_id
        for variant in old_variants_result.scalars().all()
    } if old_variants_result is not None else {}
    old_items = Counter(
        {
            old_variant_public_ids[item.variant_id]: item.quantity
            for item in order.items
            if item.variant_id in old_variant_public_ids
        }
    )
    new_items = Counter()
    if requested_items is not None:
        for item in requested_items:
            new_items[item.variant_id] += item.quantity
    items_changed = requested_items is not None and (
        any(item.variant_id is None for item in order.items) or old_items != new_items
    )

    if config and config.cutover and payload.payment_status != order.payment_status:
        accounting.conflict("Modifiez les règlements depuis Comptabilité.")
    if sale and (items_changed or order.delivery_zone_id != payload.delivery_zone_id) and (
        config.paused or await accounting.order_is_frozen(db, sale)
    ):
        accounting.conflict("Le dossier financier existe. Corrigez ses montants depuis Comptabilité.")

    if items_changed and order.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Les articles ne peuvent être modifiés qu'avant la confirmation de la commande.",
        )

    try:
        if items_changed:
            if _order_reserves_stock(order.status):
                await _adjust_order_stock(db, order.items, restore=True)
                await db.flush()

            calculation = await PricingService(db).calculate_order(
                requested_items, payload.delivery_zone_id
            )
            if _order_reserves_stock(payload.status):
                await _adjust_order_stock(db, calculation["items"], restore=False)

            order.items.clear()
            for item_data in calculation["items"]:
                variant = item_data["variant"]
                product = item_data["product"]
                order.items.append(
                    OrderItem(
                        product_id=product.id,
                        variant_id=variant.id,
                        product_name=product.name,
                        variant_name=variant.display_name,
                        unit=variant.unit,
                        quantity=item_data["quantity"],
                        reserved_stock_quantity=item_data.get("reserved_stock_quantity", 0),
                        unit_price=item_data["unit_price"],
                        line_total=item_data["line_total"],
                    )
                )
            order.subtotal = calculation["subtotal"]
            if order.delivery_latitude is None:
                order.delivery_fee = calculation["delivery_fee"]
            order.total = order.subtotal + order.delivery_fee
        else:
            if order.status != payload.status:
                status_changed_to_terminal = (
                    _order_reserves_stock(order.status)
                    and not _order_reserves_stock(payload.status)
                )
                status_changed_to_active = (
                    not _order_reserves_stock(order.status)
                    and _order_reserves_stock(payload.status)
                )
                if status_changed_to_terminal:
                    await _adjust_order_stock(db, order.items, restore=True)
                elif status_changed_to_active:
                    await _adjust_order_stock(db, order.items, restore=False)

            if order.delivery_zone_id != payload.delivery_zone_id:
                if payload.delivery_zone_id is None:
                    order.delivery_fee = Decimal("0")
                else:
                    zone_result = await db.execute(
                        select(DeliveryZone).where(
                            DeliveryZone.id == payload.delivery_zone_id
                        )
                    )
                    zone = zone_result.scalar_one_or_none()
                    if zone is None or not zone.is_active:
                        raise HTTPException(
                            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                            detail="La zone de livraison sélectionnée est introuvable ou inactive.",
                        )
                    if zone.minimum_order and order.subtotal < zone.minimum_order:
                        raise HTTPException(
                            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                            detail=f"Le minimum pour cette zone est de {zone.minimum_order} TND.",
                        )
                    order.delivery_fee = zone.fee
                order.total = order.subtotal + order.delivery_fee

        if contact_changed:
            order.customer_name = normalized_name
            order.customer_phone = normalized_phone
            order.customer_email = normalized_email
            if current_phone != normalized_phone:
                order.customer = await OrderService(db)._get_or_create_customer(
                    name=normalized_name,
                    phone=normalized_phone,
                    email=normalized_email,
                )
        elif order.customer_name is None:
            order.customer_name = current_name
            order.customer_phone = current_phone
            order.customer_email = current_email

        if order.fulfillment_method == "pickup" and payload.delivery_zone_id is not None:
            order.fulfillment_method = "delivery"
        order.delivery_zone_id = payload.delivery_zone_id
        order.delivery_address = payload.delivery_address
        order.desired_date = payload.desired_date
        order.notes = payload.notes
        order.internal_notes = payload.internal_notes
        order.status = payload.status
        order.payment_status = payload.payment_status
        order.version += 1
        if config and config.cutover:
            await accounting.update_order_sale(db, order, config, admin.id, previous_status)
        await db.commit()
    except PricingError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)
        ) from exc
    except HTTPException:
        await db.rollback()
        raise
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="La commande n'a pas pu être enregistrée à cause d'un conflit de données.",
        ) from exc

    return _admin_order_payload(await _load_admin_order(db, order_id))


@router.patch("/orders/{order_id}")
async def admin_update_order_status(
    order_id: int,
    payload: OrderStatusUpdate,
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    config = await accounting.settings(db, lock=True)
    order = await _load_admin_order(db, order_id, lock=True)
    previous_status = order.status
    _check_order_version(order, payload.version)
    _validate_status_transition(order.status, payload.status)

    if _order_reserves_stock(order.status) and not _order_reserves_stock(payload.status):
        await _adjust_order_stock(db, order.items, restore=True)
    elif not _order_reserves_stock(order.status) and _order_reserves_stock(payload.status):
        await _adjust_order_stock(db, order.items, restore=False)
    order.status = payload.status
    if payload.internal_notes is not None:
        order.internal_notes = payload.internal_notes
    order.version += 1
    if config and config.cutover:
        await accounting.update_order_sale(db, order, config, admin.id, previous_status)

    await db.commit()
    return {
        "message": "Statut de commande mis à jour",
        "status": order.status,
        "version": order.version,
    }


@router.delete("/orders/{order_id}", status_code=status.HTTP_204_NO_CONTENT)
async def admin_delete_order(
    order_id: int,
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    config = await accounting.settings(db, lock=True)
    order = await _load_admin_order(db, order_id, lock=True)
    if config and config.cutover and await accounting.get_order_sale(db, order_id):
        accounting.conflict("Cette commande est liée à un dossier financier et doit être conservée.")
    if order.payment_status != "unpaid" or order.status not in {
        "pending", "cancelled", "refused"
    }:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Seules les commandes non payées, en attente, annulées ou refusées peuvent être supprimées.",
        )

    if _order_reserves_stock(order.status):
        await _adjust_order_stock(db, order.items, restore=True)
    if order.idempotency_key:
        db.add(DeletedOrderKey(key=order.idempotency_key))
    await db.delete(order)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- DEMANDES DE DEVIS ---

@router.get("/quote-requests")
async def admin_list_quotes(
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(QuoteRequest).order_by(QuoteRequest.created_at.desc()))
    return res.scalars().all()


@router.patch("/quote-requests/{quote_id}")
async def admin_update_quote_status(
    quote_id: int,
    status_val: str | None = None,
    payload: QuoteRequestUpdate | None = None,
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    next_status = payload.status if payload is not None else status_val
    if next_status is None or next_status not in {s.value for s in QuoteStatus}:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Statut de devis invalide.",
        )

    res = await db.execute(select(QuoteRequest).where(QuoteRequest.id == quote_id))
    quote = res.scalar_one_or_none()
    if not quote:
        raise HTTPException(status_code=404, detail="Demande de devis introuvable.")
    quote.status = next_status
    if payload is not None and payload.internal_notes is not None:
        quote.internal_notes = payload.internal_notes
    await db.commit()
    return {"message": "Demande mise à jour", "status": quote.status}


@router.delete("/quote-requests/{quote_id}", status_code=status.HTTP_204_NO_CONTENT)
async def admin_delete_quote(
    quote_id: int,
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(QuoteRequest).where(QuoteRequest.id == quote_id))
    quote = res.scalar_one_or_none()
    if not quote:
        raise HTTPException(status_code=404, detail="Demande de devis introuvable.")
    await db.delete(quote)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- MESSAGES DE CONTACT ---

@router.get("/contact-requests")
async def admin_list_contacts(
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(ContactRequest).order_by(ContactRequest.created_at.desc()))
    return res.scalars().all()


@router.patch("/contact-requests/{contact_id}")
async def admin_update_contact_status(
    contact_id: int,
    payload: ContactRequestUpdate,
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(ContactRequest).where(ContactRequest.id == contact_id))
    contact = res.scalar_one_or_none()
    if not contact:
        raise HTTPException(status_code=404, detail="Message de contact introuvable.")
    contact.status = payload.status
    await db.commit()
    return {"message": "Message mis à jour", "status": contact.status}


@router.delete("/contact-requests/{contact_id}", status_code=status.HTTP_204_NO_CONTENT)
async def admin_delete_contact(
    contact_id: int,
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(ContactRequest).where(ContactRequest.id == contact_id))
    contact = res.scalar_one_or_none()
    if not contact:
        raise HTTPException(status_code=404, detail="Message de contact introuvable.")
    await db.delete(contact)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- PARAMETRES & ZONES ---

@router.get("/delivery/settings")
async def get_delivery_settings(admin: AdminUser = Depends(get_current_admin), db: AsyncSession = Depends(get_db)):
    return await delivery.settings(db) or delivery.Settings()


@router.put("/delivery/settings")
async def save_delivery_settings(payload: delivery.Settings, admin: AdminUser = Depends(get_current_admin),
                                 db: AsyncSession = Depends(get_db)):
    await db.merge(DeliverySettings(id=1, config=payload.model_dump(mode="json")))
    await db.commit()
    return payload


@router.post("/delivery/simulate")
async def simulate_delivery(point: Point, config: delivery.Settings, admin: AdminUser = Depends(get_current_admin)):
    try:
        return delivery.quote(point, config)
    except PricingError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.get("/delivery-zones")
async def admin_list_delivery_zones(
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(DeliveryZone).order_by(DeliveryZone.name))
    return res.scalars().all()


@router.post("/delivery-zones")
async def admin_create_delivery_zone(
    name: str,
    fee: float,
    minimum_order: float | None = None,
    admin: AdminUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    zone = DeliveryZone(name=name, fee=Decimal(str(fee)), minimum_order=Decimal(str(minimum_order)) if minimum_order else None)
    db.add(zone)
    await db.commit()
    return zone
