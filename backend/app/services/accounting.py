from datetime import UTC, date, datetime
from decimal import Decimal
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import func, select

from app.models.accounting import AuditEvent, CashSession, Document, Expense, FinanceRole, FinanceSettings, Movement, Period, Sale
from app.models.models import Order, OrderStatus

TUNIS = ZoneInfo("Africa/Tunis")
ZERO = Decimal("0.000")
SENIOR = frozenset({"manager", "accountant"})
OPERATORS = frozenset({"manager", "cashier"})


def today() -> date:
    return datetime.now(TUNIS).date()


def order_day(order: Order) -> date:
    created = order.created_at
    return (created if created.tzinfo else created.replace(tzinfo=UTC)).astimezone(TUNIS).date()


def money(value: Decimal) -> str:
    return format(value, ".3f")


def fields(row, columns: str) -> dict:
    result = {}
    for name in columns.split():
        value = getattr(row, name)
        if isinstance(value, Decimal):
            value = money(value)
        elif isinstance(value, date):
            value = value.isoformat()
        result[name] = value
    return result


def conflict(message: str):
    raise HTTPException(409, message)


async def settings(db, *, lock: bool = False) -> FinanceSettings | None:
    return await db.get(FinanceSettings, 1, with_for_update=lock)


async def role_for(db, admin_id: int) -> str | None:
    access = await db.get(FinanceRole, admin_id)
    return access.role if access else None


async def need(db, model, key):
    row = await db.get(model, key)
    if row is None:
        raise HTTPException(404, "Enregistrement introuvable.")
    return row


async def check_day(db, effective: date):
    if effective > today():
        raise HTTPException(422, "La date de l’opération est dans le futur.")
    period = await db.get(Period, effective.replace(day=1))
    if period and period.closed:
        conflict("Cette période est clôturée.")


def audit(db, actor: int, action: str, target, reason: str | None = None):
    db.add(AuditEvent(admin_id=actor, action=action, target=str(target), reason=reason))


def order_snapshot(sale: Sale, order: Order):
    sale.label = order.customer_name or (order.customer.name if order.customer else order.order_number)
    sale.total = order.total
    sale.lines = [
        {"description": f"{line.product_name} · {line.variant_name}", "quantity": line.quantity,
         "unit_price": money(line.unit_price), "total": money(line.line_total)}
        for line in order.items
    ]
    if order.delivery_fee:
        sale.lines.append({"description": "Livraison", "quantity": 1,
                           "unit_price": money(order.delivery_fee), "total": money(order.delivery_fee)})


async def get_order_sale(db, order_id: int):
    return await db.scalar(select(Sale).where(Sale.order_id == order_id))


async def link_order(db, order: Order, config: FinanceSettings, actor: int, *, delivered_now: bool = False) -> Sale:
    sale = await get_order_sale(db, order.id)
    if sale:
        return sale
    if order.total <= ZERO:
        conflict("Cette commande n’a pas de montant à suivre.")
    sale = Sale(order_id=order.id, source="order", reference=order.order_number, created_on=max(config.cutover, order_day(order)))
    order_snapshot(sale, order)
    if order.payment_status != "unpaid" or not delivered_now and order_day(order) < config.cutover and order.status == OrderStatus.delivered:
        sale.legacy_status = order.payment_status
    if order.status in {OrderStatus.cancelled, OrderStatus.refused}:
        sale.cancelled_on = today()
    db.add(sale)
    await db.flush()
    audit(db, actor, "sale.link_order", sale.id)
    return sale


async def signed_total(db, *criteria):
    return await db.scalar(select(func.coalesce(func.sum(Movement.amount * Movement.direction), ZERO)).where(*criteria))


async def credit_total(db, sale_id: int, through: date):
    return await db.scalar(select(func.coalesce(func.sum(Document.total), ZERO)).where(
        Document.sale_id == sale_id, Document.kind == "credit", Document.issued_on <= through,
    ))


async def replacement_total(db, sale_id: int, through: date):
    return await db.scalar(select(func.coalesce(func.sum(Document.total), ZERO)).where(
        Document.sale_id == sale_id, Document.replacement.is_(True), Document.issued_on <= through,
    ))


async def sale_balance(db, sale: Sale):
    net = await signed_total(db, Movement.sale_id == sale.id)
    credits = await credit_total(db, sale.id, today())
    replacements = await replacement_total(db, sale.id, today())
    base = sale.total if sale.opening_amount is None else sale.opening_amount
    due = ZERO if sale.cancelled_on else max(ZERO, base + replacements - credits)
    return due, net


async def sync_payment_status(db, sale: Sale):
    if sale.order_id is None or sale.legacy_status is not None and sale.reviewed_on is None:
        return
    order = await need(db, Order, sale.order_id)
    due, net = await sale_balance(db, sale)
    activity = await db.scalar(select(Movement.id).where(Movement.sale_id == sale.id, Movement.kind == "refund").limit(1))
    status = "refunded" if net == ZERO and activity else "paid" if net >= due and net > ZERO else "unpaid"
    if order.payment_status != status:
        order.payment_status = status
        order.version += 1


async def order_is_frozen(db, sale: Sale) -> bool:
    return bool(sale.realized_on or sale.reviewed_on
                or await db.scalar(select(Movement.id).where(Movement.sale_id == sale.id).limit(1))
                or await db.scalar(select(Document.id).where(Document.sale_id == sale.id, Document.issued_on.is_not(None)).limit(1)))


async def update_order_sale(db, order: Order, config: FinanceSettings, actor: int, previous: str | None):
    sale = await get_order_sale(db, order.id)
    if sale and not config.paused and not await order_is_frozen(db, sale):
        order_snapshot(sale, order)
    if (order.status == OrderStatus.delivered and order.status != previous and order.total > ZERO
        and (not config.paused) and (previous is not None or order_day(order) >= config.cutover)):
        if not sale:
            sale = await link_order(db, order, config, actor, delivered_now=True)
        await check_day(db, today())
        if sale.legacy_status is None and sale.realized_on is None:
            sale.realized_on = today()
            audit(db, actor, "sale.realize", sale.id)
    if not sale:
        return
    inactive = order.status in {OrderStatus.cancelled, OrderStatus.refused}
    if inactive == bool(sale.cancelled_on):
        return
    if config.paused:
        conflict("Les opérations financières sont suspendues.")
    await check_day(db, today())
    due, _ = await sale_balance(db, sale)
    invoice = await db.scalar(select(Document.id).where(
        Document.sale_id == sale.id, Document.kind == "invoice", Document.issued_on.is_not(None),
    ).limit(1))
    if inactive and invoice and due:
        conflict("Rattachez l’avoir nécessaire avant d’annuler cette commande.")
    sale.cancelled_on = today() if inactive else None
    audit(db, actor, "sale.cancel" if inactive else "sale.reopen", sale.id)


async def open_cash(db, actor: int, role: str, effective: date) -> CashSession:
    session = await db.scalar(select(CashSession).where(CashSession.closed_on.is_(None)))
    if not session or effective != today() or effective < session.opened_on:
        conflict("Une caisse ouverte est requise pour un mouvement d’espèces du jour.")
    if role == "cashier" and session.opened_by != actor:
        raise HTTPException(403, "Cette caisse est assignée à un autre utilisateur.")
    return session


async def cash_expected(db, session: CashSession):
    return session.opening + await signed_total(db, Movement.cash_session_id == session.id)


async def expense_due(db, expense: Expense):
    credits = await expense_credits(db, expense.id)
    return expense.total - credits + await signed_total(db, Movement.expense_id == expense.id)


async def expense_credits(db, expense_id: int):
    return await db.scalar(select(func.coalesce(func.sum(Expense.total), ZERO)).where(Expense.original_id == expense_id))
