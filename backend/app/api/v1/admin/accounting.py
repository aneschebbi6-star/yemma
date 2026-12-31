"""Private accounting endpoints for the Yemma dashboard."""
from __future__ import annotations

import base64
import binascii
import csv
from dataclasses import dataclass
from uuid import uuid4
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal
from functools import wraps
from hashlib import sha256
from io import StringIO
import json
import re
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from sqlalchemy import case, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload, undefer

from app.core.deps import get_current_admin
from app.db.session import get_db
from app.models.accounting import (
    Attachment, AuditEvent, CashSession, Document, Expense, ExpenseCategory, Export, FinanceRequest,
    FinanceRole, FinanceSettings, Movement, Period, Sale, Settlement, Supplier,
)
from app.models.models import AdminUser, Order, QuoteRequest
from app.schemas import accounting as schema
from app.services import accounting as finance

router = APIRouter(prefix="/admin/accounting", tags=["ComptabilitÃ©"])
PAGE_SIZE = 25
SENIOR = finance.SENIOR
OPERATORS = finance.OPERATORS
ZERO = finance.ZERO
TRANSIT_METHODS = ("card", "online", "courier")


@dataclass
class Context:
    db: AsyncSession
    request: Request
    config: FinanceSettings
    actor: int
    role: str

    def require(self, roles):
        if self.role not in roles:
            raise HTTPException(403, "Vous nâ€™Ãªtes pas habilitÃ© Ã  effectuer cette action.")


@router.get("/access")
async def access(admin: AdminUser = Depends(get_current_admin), db: AsyncSession = Depends(get_db)):
    config = await finance.settings(db)
    enabled = bool(config and config.cutover)
    return {
        "enabled": enabled,
        "paused": bool(config and config.paused),
        "role": await finance.role_for(db, admin.id) if enabled else None,
        "today": finance.today().isoformat(),
        "admin_id": admin.id,
    }


async def context(request: Request, admin: AdminUser = Depends(get_current_admin), db: AsyncSession = Depends(get_db)):
    write = request.method == "POST"
    config = await finance.settings(db, lock=write)
    role = await finance.role_for(db, admin.id)
    if not config or not config.cutover or not role:
        raise HTTPException(403, "Ce compte nâ€™a pas accÃ¨s Ã  la comptabilitÃ©.")
    if write and config.paused:
        finance.conflict("Les opÃ©rations financiÃ¨res sont suspendues.")
    return Context(db, request, config, admin.id, role)


Ctx = Annotated[Context, Depends(context)]
Page = Annotated[int, Query(ge=1, le=10000)]


def action(name: str, roles=frozenset({"manager", "cashier", "accountant"})):
    def apply(handler):
        @wraps(handler)
        async def wrapped(**kwargs):
            ctx: Context = kwargs["ctx"]
            ctx.require(roles)
            data = kwargs["data"]
            key = ctx.request.headers.get("Idempotency-Key", "")
            if not re.fullmatch(r"[A-Za-z0-9_-]{16,64}", key):
                raise HTTPException(422, "ClÃ© de confirmation manquante ou invalide.")
            digest = sha256((ctx.request.url.path + "\n" + data.model_dump_json()).encode()).hexdigest()
            previous = await ctx.db.get(FinanceRequest, (ctx.actor, key))
            if previous:
                if previous.fingerprint != digest:
                    finance.conflict("Cette confirmation a dÃ©jÃ  servi pour une autre opÃ©ration.")
                return previous.result
            try:
                result = await handler(**kwargs)
                finance.audit(ctx.db, ctx.actor, name, result.get("id", ctx.request.url.path), getattr(data, "reason", None))
                ctx.db.add(FinanceRequest(admin_id=ctx.actor, key=key, fingerprint=digest, result=result))
                await ctx.db.commit()
            except IntegrityError:
                await ctx.db.rollback()
                finance.conflict("Une rÃ©fÃ©rence identique existe dÃ©jÃ  ou lâ€™opÃ©ration est en conflit.")
            return result
        return wrapped
    return apply


def calendar(start: date, end: date):
    if end < start or (end - start).days > 366:
        raise HTTPException(422, "Choisissez une pÃ©riode valide de 367 jours maximum.")
    return start, end


def month_start(month: date):
    if month.day != 1:
        raise HTTPException(422, "Choisissez le premier jour du mois.")
    return month


def page_query(statement, page: int):
    return statement.offset((page - 1) * PAGE_SIZE).limit(PAGE_SIZE + 1)


async def paginate(db, statement, page, serialize):
    rows = (await db.scalars(page_query(statement, page))).all()
    return {"items": [await serialize(row) for row in rows[:PAGE_SIZE]], "has_more": len(rows) > PAGE_SIZE}


async def save_attachment(db, encoded: str, filename: str) -> int:
    try:
        content = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error):
        raise HTTPException(422, "Le justificatif est illisible.") from None
    if len(content) > 4 * 1024 * 1024:
        raise HTTPException(422, "Le justificatif dÃ©passe 4 Mio.")
    if content.startswith(b"%PDF-"):
        content_type = "application/pdf"
    elif content.startswith(b"\x89PNG\r\n\x1a\n"):
        content_type = "image/png"
    elif content.startswith(b"\xff\xd8\xff"):
        content_type = "image/jpeg"
    else:
        raise HTTPException(422, "Choisissez un fichier PDF, PNG ou JPEG.")
    row = Attachment(filename=filename, content_type=content_type, content=content)
    db.add(row)
    await db.flush()
    return row.id


def movement_data(row):
    return finance.fields(row, "id kind method effective_on amount direction reference original_id cash_session_id reason")


async def sale_data(db, sale, *, detail=False):
    due, net = await finance.sale_balance(db, sale)
    data = finance.fields(sale, "id order_id quote_id source reference label total realized_on due_on cancelled_on legacy_status reviewed_on opening_amount")
    data.update(due=finance.money(due), net=finance.money(net), to_collect=finance.money(max(ZERO, due - net)),
                to_refund=finance.money(max(ZERO, net - due)))
    if detail:
        movements = (await db.scalars(select(Movement).where(Movement.sale_id == sale.id).order_by(Movement.id.desc()))).all()
        data.update(lines=sale.lines, movements=[movement_data(row) for row in movements])
    return data


@router.get("/sales")
async def sales(ctx: Ctx, page: Page = 1, search: str = Query("", max_length=120),
                source: str = Query("", max_length=24), state: str = Query("", max_length=24)):
    statement = select(Sale).order_by(Sale.id.desc())
    if search:
        statement = statement.where(Sale.reference.icontains(search, autoescape=True))
    if source:
        statement = statement.where(Sale.source == source)
    if state == "history":
        statement = statement.where(Sale.legacy_status.is_not(None), Sale.reviewed_on.is_(None))
    if state == "realized":
        statement = statement.where(Sale.realized_on.is_not(None))
    if state == "cancelled":
        statement = statement.where(Sale.cancelled_on.is_not(None))
    return await paginate(ctx.db, statement, page, lambda row: sale_data(ctx.db, row))


@router.get("/sales/{sale_id}")
async def sale_detail(sale_id: int, ctx: Ctx):
    return await sale_data(ctx.db, await finance.need(ctx.db, Sale, sale_id), detail=True)


@router.get("/orders/{order_id}")
async def order_sale(order_id: int, ctx: Ctx):
    order = await finance.need(ctx.db, Order, order_id)
    sale = await finance.get_order_sale(ctx.db, order_id)
    return {"sale_id": sale.id if sale else None, "reference": order.order_number,
            "total": finance.money(order.total), "status": order.status, "finance": await sale_data(ctx.db, sale, detail=True) if sale else None}


@router.get("/historical-orders")
async def historical_orders(ctx: Ctx, page: Page = 1):
    ctx.require(SENIOR)
    cutover = datetime.combine(ctx.config.cutover, time.min, finance.TUNIS).astimezone(UTC)
    query = select(Order).where(Order.created_at < cutover, Order.total > ZERO,
        or_(Order.payment_status.in_(["paid", "refunded"]), Order.status == "delivered"),
        ~select(Sale.id).where(Sale.order_id == Order.id).exists(),
    ).order_by(Order.id.desc())
    async def serialize(row):
        return finance.fields(row, "id order_number total payment_status created_at")
    return await paginate(ctx.db, query, page, serialize)


@router.post("/sales")
@action("sale.create")
async def create_sale(data: schema.SaleInput, ctx: Ctx):
    if data.payment and (data.order_id or not data.effective_on or data.payment.amount != data.total):
        raise HTTPException(422, "Pour une vente encaissée, indiquez la date et le montant total reçu.")
    if data.quote_id:
        await finance.need(ctx.db, QuoteRequest, data.quote_id)
    if data.order_id:
        order = await ctx.db.scalar(select(Order).where(Order.id == data.order_id).options(
            selectinload(Order.customer), selectinload(Order.items)).with_for_update())
        if order is None:
            raise HTTPException(404, "Commande introuvable.")
        sale = await finance.link_order(ctx.db, order, ctx.config, ctx.actor)
        if data.quote_id and sale.quote_id not in {None, data.quote_id}:
            finance.conflict("Ce dossier est dÃ©jÃ  liÃ© Ã  un autre devis.")
    else:
        ctx.require(OPERATORS)
        if not all((data.source, data.label, data.total)):
            raise HTTPException(422, "Indiquez le canal, la rÃ©fÃ©rence, le libellÃ© et le montant.")
        sale = Sale(source=data.source, reference=data.reference or f"VENTE-{uuid4().hex[:16].upper()}", label=data.label, total=data.total,
                    created_on=data.effective_on or finance.today(),
                    lines=[{"description": data.label, "quantity": 1, "unit_price": finance.money(data.total),
                            "total": finance.money(data.total)}])
        ctx.db.add(sale)
    if data.quote_id:
        sale.quote_id = data.quote_id
    if data.due_on:
        sale.due_on = data.due_on
    if data.effective_on:
        if data.order_id:
            finance.conflict("Confirmez une prestation liÃ©e depuis la fiche de vente.")
        await finance.check_day(ctx.db, data.effective_on)
        sale.realized_on = data.effective_on
    await ctx.db.flush()
    if data.payment:
        payment = schema.PaymentInput(effective_on=data.effective_on, payments=[data.payment])
        await record_sale_payment(sale, payment, ctx)
    return {"id": sale.id}


@router.post("/sales/{sale_id}/link-order")
@action("sale.link_external_order", SENIOR)
async def link_external_order(sale_id: int, data: schema.LinkOrderInput, ctx: Ctx):
    sale = await finance.need(ctx.db, Sale, sale_id)
    order = await ctx.db.get(Order, data.order_id, with_for_update=True)
    if order is None:
        raise HTTPException(404, "Commande introuvable.")
    if (sale.order_id or sale.cancelled_on or await finance.get_order_sale(ctx.db, order.id)
        or order.total != sale.total or order.payment_status != "unpaid"
        or order.status in {"cancelled", "refused"}):
        finance.conflict("La commande doit Ãªtre active, sans dossier existant et du mÃªme montant.")
    sale.order_id = order.id
    await ctx.db.flush()
    await finance.sync_payment_status(ctx.db, sale)
    return {"id": sale.id}


@router.post("/sales/{sale_id}/realize")
@action("sale.realize", OPERATORS)
async def realize(sale_id: int, data: schema.DateInput, ctx: Ctx):
    sale = await finance.need(ctx.db, Sale, sale_id)
    await finance.check_day(ctx.db, data.effective_on)
    if sale.cancelled_on or sale.realized_on or sale.legacy_status is not None:
        finance.conflict("Ce dossier ne peut pas Ãªtre marquÃ© comme rÃ©alisÃ© dans son Ã©tat actuel.")
    if sale.order_id and (await finance.need(ctx.db, Order, sale.order_id)).status != "delivered":
        finance.conflict("La commande doit dâ€™abord Ãªtre livrÃ©e.")
    sale.realized_on = data.effective_on
    return {"id": sale.id}


@router.post("/sales/{sale_id}/cancel")
@action("sale.cancel", SENIOR)
async def cancel(sale_id: int, data: schema.ReasonInput, ctx: Ctx):
    sale = await finance.need(ctx.db, Sale, sale_id)
    await finance.check_day(ctx.db, data.effective_on)
    if sale.order_id or sale.cancelled_on or sale.realized_on:
        finance.conflict("Utilisez la commande liÃ©e ou un avoir pour corriger cette vente.")
    issued = await ctx.db.scalar(select(Document.id).where(Document.sale_id == sale.id, Document.issued_on.is_not(None)).limit(1))
    if issued and (await finance.sale_balance(ctx.db, sale))[0]:
        finance.conflict("Rattachez lâ€™avoir nÃ©cessaire avant dâ€™annuler cette vente.")
    sale.cancelled_on = data.effective_on
    return {"id": sale.id}


@router.post("/sales/{sale_id}/review")
@action("sale.review", SENIOR)
async def review(sale_id: int, data: schema.ReviewInput, ctx: Ctx):
    sale = await finance.need(ctx.db, Sale, sale_id)
    await finance.check_day(ctx.db, data.effective_on)
    if not sale.legacy_status or sale.reviewed_on or await finance.order_is_frozen(ctx.db, sale):
        finance.conflict("Ce dossier ne peut plus Ãªtre repris comme solde dâ€™ouverture.")
    if data.amount_due > sale.total:
        finance.conflict("Le solde dâ€™ouverture dÃ©passe le montant historique.")
    sale.reviewed_on = data.effective_on
    sale.opening_amount = data.amount_due
    await ctx.db.flush()
    await finance.sync_payment_status(ctx.db, sale)
    return {"id": sale.id}


async def add_payments(ctx: Context, data: schema.PaymentInput, limit, *, sale=None, expense=None):
    await finance.check_day(ctx.db, data.effective_on)
    if sum(line.amount for line in data.payments) > limit:
        finance.conflict("Le rÃ¨glement dÃ©passe le solde de ce dossier.")
    if any(line.method != "cash" and not line.reference for line in data.payments):
        raise HTTPException(422, "Indiquez une rÃ©fÃ©rence pour chaque rÃ¨glement hors espÃ¨ces.")
    cash_session = None
    if any(line.method == "cash" for line in data.payments):
        cash_session = await finance.open_cash(ctx.db, ctx.actor, ctx.role, data.effective_on)
    if expense and cash_session and await finance.cash_expected(ctx.db, cash_session) < sum(
        line.amount for line in data.payments if line.method == "cash"
    ):
        finance.conflict("Les espÃ¨ces disponibles sont insuffisantes.")
    rows = []
    for line in data.payments:
        row = Movement(
            sale_id=sale.id if sale else None, expense_id=expense.id if expense else None,
            cash_session_id=cash_session.id if line.method == "cash" else None,
            kind="receipt" if sale else "supplier_payment", direction=1 if sale else -1,
            method=line.method, reference=line.reference, effective_on=data.effective_on, amount=line.amount,
        )
        ctx.db.add(row)
        rows.append(row)
    await ctx.db.flush()
    return [row.id for row in rows]


@router.post("/orders/{order_id}/payments")
@action("order.pay", OPERATORS)
async def pay_order(order_id: int, data: schema.PaymentInput, ctx: Ctx):
    order = await ctx.db.scalar(select(Order).where(Order.id == order_id).options(
        selectinload(Order.customer), selectinload(Order.items)).with_for_update())
    if order is None:
        raise HTTPException(404, "Commande introuvable.")
    sale = await finance.link_order(ctx.db, order, ctx.config, ctx.actor)
    return await record_sale_payment(sale, data, ctx)


@router.post("/sales/{sale_id}/payments")
@action("sale.pay", OPERATORS)
async def pay_sale(sale_id: int, data: schema.PaymentInput, ctx: Ctx):
    sale = await finance.need(ctx.db, Sale, sale_id)
    return await record_sale_payment(sale, data, ctx)


async def record_sale_payment(sale: Sale, data: schema.PaymentInput, ctx: Context):
    if sale.cancelled_on or sale.legacy_status and not sale.reviewed_on:
        finance.conflict("Ce dossier ne peut pas Ãªtre encaissÃ© avant rÃ©gularisation.")
    due, net = await finance.sale_balance(ctx.db, sale)
    ids = await add_payments(ctx, data, due - net, sale=sale)
    await finance.sync_payment_status(ctx.db, sale)
    return {"id": sale.id, "movements": ids}


async def correction(ctx: Context, movement_id: int, data, *, refund: bool):
    original = await finance.need(ctx.db, Movement, movement_id)
    await finance.check_day(ctx.db, data.effective_on)
    if data.effective_on < original.effective_on or original.kind not in {"receipt", "supplier_payment"}:
        finance.conflict("Ce mouvement ne peut pas Ãªtre corrigÃ© Ã  cette date.")
    prior = await ctx.db.scalar(select(func.coalesce(func.sum(Movement.amount), ZERO)).where(Movement.original_id == original.id))
    amount = data.amount if refund else original.amount
    if amount + prior > original.amount:
        finance.conflict("Ce montant dÃ©passe la part disponible du mouvement dâ€™origine.")
    if refund and original.expense_id:
        expense = await finance.need(ctx.db, Expense, original.expense_id)
        if amount > -await finance.expense_due(ctx.db, expense):
            finance.conflict("Enregistrez dâ€™abord lâ€™avoir du fournisseur pour le montant Ã  rÃ©cupÃ©rer.")
    cash_id = None
    if original.method == "cash":
        session = await finance.open_cash(ctx.db, ctx.actor, ctx.role, data.effective_on)
        if not refund and original.cash_session_id != session.id:
            finance.conflict("Un Ã©cart dâ€™une caisse clÃ´turÃ©e passe par une correction supervisÃ©e de caisse.")
        if original.direction == 1 and await finance.cash_expected(ctx.db, session) < amount:
            finance.conflict("Les espÃ¨ces disponibles sont insuffisantes.")
        cash_id = session.id
    reference = data.reference if refund else None
    if refund and original.method != "cash" and not reference:
        raise HTTPException(422, "Indiquez la rÃ©fÃ©rence de restitution.")
    if not refund and await ctx.db.scalar(select(Settlement.id).where(Settlement.movement_id == original.id).limit(1)):
        finance.conflict("Ce mouvement a dÃ©jÃ  Ã©tÃ© rapprochÃ©.")
    kind = "supplier_refund" if refund and original.expense_id else "refund" if refund else "reversal"
    row = Movement(sale_id=original.sale_id, expense_id=original.expense_id, cash_session_id=cash_id,
                   original_id=original.id, kind=kind, method=original.method,
                   effective_on=data.effective_on, amount=amount, direction=-original.direction,
                   reference=reference, reason=data.reason)
    ctx.db.add(row)
    await ctx.db.flush()
    if original.sale_id:
        await finance.sync_payment_status(ctx.db, await finance.need(ctx.db, Sale, original.sale_id))
    return {"id": row.id}


@router.post("/payments/{movement_id}/refunds")
@action("payment.refund", SENIOR)
async def refund(movement_id: int, data: schema.RefundInput, ctx: Ctx):
    return await correction(ctx, movement_id, data, refund=True)


@router.post("/movements/{movement_id}/reversals")
@action("movement.reverse", SENIOR)
async def reverse(movement_id: int, data: schema.ReasonInput, ctx: Ctx):
    return await correction(ctx, movement_id, data, refund=False)


@router.get("/suppliers")
async def suppliers(ctx: Ctx):
    ctx.require(SENIOR)
    rows = (await ctx.db.scalars(select(Supplier).order_by(Supplier.name))).all()
    return [finance.fields(row, "id name") for row in rows]


@router.post("/suppliers")
@action("supplier.create", SENIOR)
async def create_supplier(data: schema.SupplierInput, ctx: Ctx):
    row = Supplier(name=data.name)
    ctx.db.add(row)
    await ctx.db.flush()
    return {"id": row.id}


async def expense_data(db, row, *, detail=False):
    data = finance.fields(row, "id original_id supplier_id attachment_id reference category effective_on due_on total")
    data["supplier"] = (await finance.need(db, Supplier, row.supplier_id)).name if row.supplier_id else None
    data["description"] = row.description
    due = ZERO if row.original_id else await finance.expense_due(db, row)
    data["due"] = finance.money(max(ZERO, due))
    data["to_refund"] = finance.money(max(ZERO, -due))
    if detail:
        movements = (await db.scalars(select(Movement).where(Movement.expense_id == row.id).order_by(Movement.id.desc()))).all()
        data["movements"] = [movement_data(movement) for movement in movements]
    return data


@router.get("/expenses")
async def expenses(ctx: Ctx, page: Page = 1, category: str = "", start: date | None = None, end: date | None = None, search: str = Query("", max_length=120)):
    ctx.require(SENIOR)
    stmt = select(Expense).order_by(Expense.effective_on.desc(), Expense.id.desc())
    if category:
        stmt = stmt.where(Expense.category == category)
    if start:
        stmt = stmt.where(Expense.effective_on >= start)
    if end:
        stmt = stmt.where(Expense.effective_on <= end)
    if search:
        stmt = stmt.where(or_(Expense.reference.icontains(search, autoescape=True), Expense.description.icontains(search, autoescape=True)))
    return await paginate(ctx.db, stmt,
                          page, lambda row: expense_data(ctx.db, row))


@router.get("/expenses/{expense_id}")
async def expense_detail(expense_id: int, ctx: Ctx):
    ctx.require(SENIOR)
    return await expense_data(ctx.db, await finance.need(ctx.db, Expense, expense_id), detail=True)


@router.post("/expenses")
@action("expense.create", SENIOR)
async def create_expense(data: schema.ExpenseInput, ctx: Ctx):
    await finance.check_day(ctx.db, data.effective_on)
    if data.supplier_id:
        await finance.need(ctx.db, Supplier, data.supplier_id)
    if data.category not in DEFAULT_CATEGORIES:
        await finance.need(ctx.db, ExpenseCategory, data.category)
    duplicate = await ctx.db.scalar(select(Expense.id).where(
        Expense.supplier_id == data.supplier_id, Expense.reference == data.reference,
    ).limit(1))
    if duplicate:
        finance.conflict("Cette référence de dépense est déjà enregistrée pour ce fournisseur.")
    if data.category == "waste" and data.payment is None:
        raise HTTPException(422, "Le gaspillage doit correspondre Ã  une dÃ©pense distincte effectivement payÃ©e.")
    attachment = await save_attachment(ctx.db, data.file, data.filename or "justificatif") if data.file else None
    row = Expense(**data.model_dump(exclude={"file", "filename", "payment"}), attachment_id=attachment)
    ctx.db.add(row)
    await ctx.db.flush()
    if data.payment:
        payment = schema.PaymentInput.model_construct(effective_on=data.effective_on, payments=[data.payment])
        if data.payment.amount != data.total:
            finance.conflict("Le paiement initial doit correspondre au montant de la dÃ©pense.")
        await add_payments(ctx, payment, row.total, expense=row)
    return {"id": row.id}


@router.post("/expenses/{expense_id}/payments")
@action("expense.pay", SENIOR)
async def pay_expense(expense_id: int, data: schema.PaymentInput, ctx: Ctx):
    row = await finance.need(ctx.db, Expense, expense_id)
    if row.original_id or data.effective_on < row.effective_on:
        finance.conflict("Le rÃ¨glement prÃ©cÃ¨de la date de la dÃ©pense.")
    ids = await add_payments(ctx, data, await finance.expense_due(ctx.db, row), expense=row)
    return {"id": row.id, "movements": ids}


@router.post("/expenses/{expense_id}/credits")
@action("expense.credit", SENIOR)
async def credit_expense(expense_id: int, data: schema.ExpenseCreditInput, ctx: Ctx):
    original = await finance.need(ctx.db, Expense, expense_id)
    await finance.check_day(ctx.db, data.effective_on)
    if (original.original_id or data.effective_on < original.effective_on
        or data.total + await finance.expense_credits(ctx.db, original.id) > original.total):
        finance.conflict("VÃ©rifiez la piÃ¨ce dâ€™origine et le montant encore rectifiable.")
    attachment = await save_attachment(ctx.db, data.file, data.filename)
    row = Expense(original_id=original.id, supplier_id=original.supplier_id, category=original.category,
                  reference=data.reference, effective_on=data.effective_on, total=data.total, attachment_id=attachment)
    ctx.db.add(row)
    await ctx.db.flush()
    return {"id": row.id}


async def cash_data(db, row, *, detail=False):
    data = finance.fields(row, "id opened_on opening closed_on counted expected difference reason opened_by")
    if row.closed_on is None:
        data["expected"] = finance.money(await finance.cash_expected(db, row))
    if detail:
        result = await db.scalars(select(Movement).where(Movement.cash_session_id == row.id).order_by(Movement.id.desc()))
        data["movements"] = [movement_data(movement) for movement in result]
    return data


@router.get("/cash-sessions")
async def cash_sessions(ctx: Ctx, page: Page = 1):
    statement = select(CashSession).order_by(CashSession.id.desc())
    if ctx.role == "cashier":
        statement = statement.where(CashSession.opened_by == ctx.actor)
    listing = await paginate(ctx.db, statement, page, lambda row: cash_data(ctx.db, row))
    listing["active"] = bool(await ctx.db.scalar(select(CashSession.id).where(CashSession.closed_on.is_(None)).limit(1)))
    return listing


@router.get("/cash-sessions/{session_id}")
async def cash_details(session_id: int, ctx: Ctx):
    row = await finance.need(ctx.db, CashSession, session_id)
    if ctx.role == "cashier" and row.opened_by != ctx.actor:
        raise HTTPException(403, "Cette caisse est assignÃ©e Ã  un autre utilisateur.")
    return await cash_data(ctx.db, row, detail=True)


@router.post("/cash-sessions")
@action("cash.open", OPERATORS)
async def open_cash(data: schema.OpeningInput, ctx: Ctx):
    await finance.check_day(ctx.db, data.effective_on)
    if data.effective_on != finance.today() or await ctx.db.scalar(
        select(CashSession.id).where(CashSession.closed_on.is_(None)).limit(1)
    ):
        finance.conflict("Une seule session de caisse peut Ãªtre ouverte, Ã  la date du jour.")
    row = CashSession(opened_by=ctx.actor, opened_on=data.effective_on, opening=data.opening)
    ctx.db.add(row)
    await ctx.db.flush()
    return {"id": row.id}


@router.post("/cash-sessions/{session_id}/movements")
@action("cash.move", OPERATORS)
async def cash_move(session_id: int, data: schema.CashInput, ctx: Ctx):
    await finance.check_day(ctx.db, data.effective_on)
    session = await finance.open_cash(ctx.db, ctx.actor, ctx.role, data.effective_on)
    if session.id != session_id:
        finance.conflict("Rechargez la session de caisse active.")
    if data.kind.startswith("adjustment"):
        ctx.require({"manager"})
    sign = 1 if data.kind in {"deposit", "adjustment_in"} else -1
    if sign < 0 and data.amount > await finance.cash_expected(ctx.db, session):
        finance.conflict("Les espÃ¨ces disponibles sont insuffisantes.")
    row = Movement(cash_session_id=session.id, kind=data.kind, method="cash", effective_on=data.effective_on,
                   amount=data.amount, direction=sign, reason=data.reason)
    ctx.db.add(row)
    await ctx.db.flush()
    return {"id": row.id}


@router.post("/cash-sessions/{session_id}/close")
@action("cash.close", OPERATORS)
async def close_cash(session_id: int, data: schema.ClosingInput, ctx: Ctx):
    await finance.check_day(ctx.db, data.effective_on)
    session = await finance.open_cash(ctx.db, ctx.actor, ctx.role, data.effective_on)
    if session.id != session_id:
        finance.conflict("Rechargez la session de caisse active.")
    expected = await finance.cash_expected(ctx.db, session)
    difference = data.counted - expected
    if abs(difference) > ctx.config.cash_threshold and (ctx.role != "manager" or not data.reason):
        finance.conflict("Cet Ã©cart doit Ãªtre validÃ© par le gÃ©rant avec un motif.")
    session.closed_on = data.effective_on
    session.expected = expected
    session.counted = data.counted
    session.difference = difference
    session.reason = data.reason
    return {"id": session.id, "difference": finance.money(difference)}


async def gross_reconciled(db, movement_id):
    return await db.scalar(select(func.coalesce(func.sum(Settlement.gross), ZERO)).where(Settlement.movement_id == movement_id))


def pending_settlements(through: date | None = None):
    gross = select(func.coalesce(func.sum(Settlement.gross), ZERO)).where(Settlement.movement_id == Movement.id)
    reversal = select(Movement.original_id).where(Movement.kind == "reversal", Movement.original_id.is_not(None))
    if through:
        gross = gross.where(Settlement.effective_on <= through)
        reversal = reversal.where(Movement.effective_on <= through)
    remaining = Movement.amount - gross.correlate(Movement).scalar_subquery()
    return remaining, (Movement.kind == "receipt", Movement.method.in_(TRANSIT_METHODS),
                       remaining > ZERO, ~Movement.id.in_(reversal))


@router.get("/settlements")
async def settlements(ctx: Ctx, page: Page = 1):
    ctx.require(SENIOR)
    async def serialize(row):
        result = finance.fields(row, "id movement_id attachment_id reference effective_on gross fees")
        result["net"] = finance.money(row.gross - row.fees)
        return result
    return await paginate(ctx.db, select(Settlement).order_by(Settlement.id.desc()), page, serialize)


@router.get("/settlement-candidates")
async def candidates(ctx: Ctx, page: Page = 1):
    ctx.require(SENIOR)
    _, criteria = pending_settlements()
    query = select(Movement).where(*criteria).order_by(Movement.id.desc())
    async def serialize(row):
        result = movement_data(row)
        result["remaining"] = finance.money(row.amount - await gross_reconciled(ctx.db, row.id))
        return result
    return await paginate(ctx.db, query, page, serialize)


@router.post("/settlements")
@action("settlement.create", SENIOR)
async def settle(data: schema.SettlementInput, ctx: Ctx):
    await finance.check_day(ctx.db, data.effective_on)
    movement = await finance.need(ctx.db, Movement, data.movement_id)
    reversed_id = await ctx.db.scalar(select(Movement.id).where(
        Movement.original_id == movement.id, Movement.kind == "reversal",
    ).limit(1))
    if (movement.kind != "receipt" or movement.method not in TRANSIT_METHODS or reversed_id
        or data.effective_on < movement.effective_on or data.fees > data.gross
        or data.gross + await gross_reconciled(ctx.db, movement.id) > movement.amount):
        finance.conflict("VÃ©rifiez la date, les frais et le montant restant Ã  rapprocher.")
    attachment = await save_attachment(ctx.db, data.file, data.filename)
    row = Settlement(**data.model_dump(exclude={"file", "filename"}), attachment_id=attachment)
    ctx.db.add(row)
    await ctx.db.flush()
    return {"id": row.id}


@router.get("/documents")
async def documents(ctx: Ctx, page: Page = 1, sale_id: int | None = None):
    ctx.require(SENIOR)
    query = select(Document).order_by(Document.id.desc())
    if sale_id:
        query = query.where(Document.sale_id == sale_id)
    async def serialize(row):
        return finance.fields(row, "id sale_id original_id kind customer_label total source number issued_on attachment_id lines tax_breakdown voided_on")
    return await paginate(ctx.db, query, page, serialize)


@router.post("/documents")
@action("document.draft", SENIOR)
async def draft_document(data: schema.DraftInput, ctx: Ctx):
    sale = await finance.need(ctx.db, Sale, data.sale_id)
    if sale.cancelled_on or sale.legacy_status and not sale.reviewed_on:
        finance.conflict("Le dossier doit dâ€™abord Ãªtre rÃ©gularisÃ©.")
    original = await finance.need(ctx.db, Document, data.original_id) if data.original_id else None
    if original and (original.sale_id != sale.id or original.kind != "invoice" or not original.issued_on):
        finance.conflict("Choisissez une facture originale Ã©mise pour ce dossier.")
    total = data.total if original else sale.total
    if total is None or total <= ZERO:
        raise HTTPException(422, "Indiquez un montant positif.")
    doc = Document(sale_id=sale.id, original_id=data.original_id, kind="credit" if original else "invoice",
                   customer_label=data.customer_label, total=total,
                   lines=[{"description": "Avoir sur " + original.number, "total": finance.money(total)}] if original else sale.lines)
    ctx.db.add(doc)
    await ctx.db.flush()
    return {"id": doc.id}


@router.post("/documents/{document_id}/register")
@action("document.register_external", SENIOR)
async def register_document(document_id: int, data: schema.DocumentInput, ctx: Ctx):
    row = await finance.need(ctx.db, Document, document_id)
    sale = await finance.need(ctx.db, Sale, row.sale_id)
    await finance.check_day(ctx.db, data.effective_on)
    if row.issued_on or row.voided_on or sale.cancelled_on:
        finance.conflict("Cette piÃ¨ce est dÃ©jÃ  enregistrÃ©e ou le dossier est annulÃ©.")
    if row.original_id:
        original = await finance.need(ctx.db, Document, row.original_id)
        existing = await ctx.db.scalar(select(func.coalesce(func.sum(Document.total), ZERO)).where(
            Document.original_id == original.id, Document.issued_on.is_not(None),
        ))
        if data.effective_on < original.issued_on or row.total + existing > original.total:
            finance.conflict("Les avoirs dÃ©passent la facture dâ€™origine ou la date est invalide.")
    else:
        invoices = await ctx.db.scalar(select(func.coalesce(func.sum(Document.total), ZERO)).where(
            Document.sale_id == sale.id, Document.kind == "invoice", Document.issued_on.is_not(None),
        ))
        if invoices > await finance.credit_total(ctx.db, sale.id, data.effective_on) or row.total != sale.total or row.lines != sale.lines:
            finance.conflict("VÃ©rifiez la facture existante ou recrÃ©ez un brouillon avec les montants actuels.")
        row.replacement = invoices > ZERO
    if data.tax_breakdown:
        breakdown = data.tax_breakdown
        if sum(line.base + line.amount for line in breakdown.lines) + breakdown.stamp != row.total:
            finance.conflict("Le total ventilÃ© doit correspondre au montant de la piÃ¨ce.")
        row.tax_breakdown = breakdown.model_dump(mode="json")
    row.attachment_id = await save_attachment(ctx.db, data.file, data.filename)
    row.number = data.number
    row.source = data.source
    row.issued_on = data.effective_on
    await ctx.db.flush()
    await finance.sync_payment_status(ctx.db, sale)
    return {"id": row.id}


@router.post("/documents/{document_id}/discard")
@action("document.discard", SENIOR)
async def discard_document(document_id: int, data: schema.ReasonInput, ctx: Ctx):
    row = await finance.need(ctx.db, Document, document_id)
    await finance.check_day(ctx.db, data.effective_on)
    if row.issued_on or row.voided_on:
        finance.conflict("Seuls les brouillons actifs peuvent Ãªtre abandonnÃ©s.")
    row.voided_on = data.effective_on
    return {"id": row.id}


@router.get("/attachments/{attachment_id}")
async def download_attachment(attachment_id: int, ctx: Ctx):
    ctx.require(SENIOR)
    row = await ctx.db.scalar(select(Attachment).where(Attachment.id == attachment_id).options(undefer(Attachment.content)))
    if not row:
        raise HTTPException(404, "Justificatif introuvable.")
    extension = {"application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png"}[row.content_type]
    return Response(row.content, media_type=row.content_type, headers={
        "Content-Disposition": f'attachment; filename="justificatif-{row.id}.{extension}"',
        "X-Content-Type-Options": "nosniff",
    })


@router.get("/summary")
async def summary(start: date, end: date, ctx: Ctx):
    calendar(start, end)
    db = ctx.db
    document_delta = case((Document.kind == "credit", -Document.total), (Document.replacement.is_(True), Document.total), else_=ZERO)
    early_adjustments = select(func.coalesce(func.sum(document_delta), ZERO)).where(
        Document.sale_id == Sale.id, Document.issued_on <= Sale.realized_on,
    ).correlate(Sale).scalar_subquery()
    sales_total = await db.scalar(select(func.coalesce(func.sum(Sale.total + early_adjustments), ZERO)).where(
        Sale.realized_on.between(start, end), Sale.legacy_status.is_(None),
    ))
    sales_adjustments = await db.scalar(select(func.coalesce(func.sum(document_delta), ZERO)).join(Sale).where(
        Document.issued_on.between(start, end), Sale.realized_on < Document.issued_on, Sale.legacy_status.is_(None),
    ))
    receipts = await finance.signed_total(db, Movement.sale_id.is_not(None), Movement.effective_on.between(start, end))
    method_rows = await db.execute(select(Movement.method, func.sum(Movement.amount * Movement.direction)).where(
        Movement.sale_id.is_not(None), Movement.effective_on.between(start, end),
    ).group_by(Movement.method).order_by(Movement.method))
    result = {"sales": finance.money(sales_total + sales_adjustments), "receipts": finance.money(receipts),
              "by_method": {method: finance.money(total) for method, total in method_rows}}
    if ctx.role == "cashier":
        return result
    invoice_docs = await db.execute(select(Document.kind, func.sum(Document.total)).where(
        Document.issued_on.between(start, end),
    ).group_by(Document.kind))
    invoice = dict(invoice_docs.all())
    expense = await db.scalar(select(func.coalesce(func.sum(case((Expense.original_id.is_not(None), -Expense.total), else_=Expense.total)), ZERO)).where(
        Expense.effective_on.between(start, end),
    ))
    paid = -await finance.signed_total(db, Movement.expense_id.is_not(None), Movement.effective_on.between(start, end))
    bank_received, fees = (await db.execute(select(
        func.coalesce(func.sum(Settlement.gross - Settlement.fees), ZERO), func.coalesce(func.sum(Settlement.fees), ZERO),
    ).where(Settlement.effective_on.between(start, end)))).one()
    treasury = bank_received + await finance.signed_total(
        db, Movement.effective_on.between(start, end), Movement.kind != "bank_deposit",
        or_(Movement.method.in_(["cash", "bank"]), Movement.expense_id.is_not(None), Movement.kind == "refund"),
    )
    remaining, transit_filters = pending_settlements(end)
    transit = await db.scalar(select(func.coalesce(func.sum(remaining), ZERO)).where(*transit_filters, Movement.effective_on <= end))
    payments = select(Movement.sale_id, func.sum(Movement.amount * Movement.direction).label("net")).where(
        Movement.sale_id.is_not(None), Movement.effective_on <= end,
    ).group_by(Movement.sale_id).subquery()
    adjustments = select(Document.sale_id, func.sum(document_delta).label("delta")).where(Document.issued_on <= end).group_by(Document.sale_id).subquery()
    due = case(
        (Sale.cancelled_on <= end, ZERO),
        else_=func.coalesce(Sale.opening_amount, Sale.total) + func.coalesce(adjustments.c.delta, ZERO),
    )
    net_balance = due - func.coalesce(payments.c.net, ZERO)
    balances = await db.execute(select(
        func.coalesce(func.sum(case((net_balance > ZERO, net_balance), else_=ZERO)), ZERO),
        func.coalesce(func.sum(case((net_balance < ZERO, -net_balance), else_=ZERO)), ZERO),
    ).select_from(Sale).outerjoin(payments, payments.c.sale_id == Sale.id).outerjoin(adjustments, adjustments.c.sale_id == Sale.id).where(
        Sale.created_on <= end,
        or_(Sale.legacy_status.is_(None), Sale.reviewed_on <= end),
    ))
    receivable, refund_due = balances.one()
    supplier_moves = select(Movement.expense_id, func.sum(Movement.amount * Movement.direction).label("net")).where(
        Movement.expense_id.is_not(None), Movement.effective_on <= end,
    ).group_by(Movement.expense_id).subquery()
    supplier_credits = select(Expense.original_id, func.sum(Expense.total).label("total")).where(
        Expense.original_id.is_not(None), Expense.effective_on <= end,
    ).group_by(Expense.original_id).subquery()
    supplier_due = Expense.total - func.coalesce(supplier_credits.c.total, ZERO) + func.coalesce(supplier_moves.c.net, ZERO)
    payable = await db.scalar(select(func.coalesce(func.sum(case((supplier_due > ZERO, supplier_due), else_=ZERO)), ZERO))
        .select_from(Expense).outerjoin(supplier_moves, supplier_moves.c.expense_id == Expense.id)
        .outerjoin(supplier_credits, supplier_credits.c.original_id == Expense.id)
        .where(Expense.original_id.is_(None), Expense.effective_on <= end))
    pending_history = await db.scalar(select(func.count(Sale.id)).where(Sale.legacy_status.is_not(None), Sale.reviewed_on.is_(None)))
    pending_documents = await db.scalar(select(func.count(Document.id)).where(Document.issued_on.is_(None), Document.voided_on.is_(None)))
    result.update(
        invoices=finance.money(invoice.get("invoice", ZERO) - invoice.get("credit", ZERO)),
        expenses=finance.money(expense), supplier_payments=finance.money(paid), fees=finance.money(fees),
        receivable=finance.money(receivable), refunds_due=finance.money(refund_due),
        supplier_due=finance.money(payable), treasury_change=finance.money(treasury), in_transit=finance.money(transit),
        pending_history=pending_history, draft_documents=pending_documents,
    )
    return result


def csv_cell(value):
    if value is None:
        return ""
    if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@", "\t", "\r", "\n")):
        return "'" + value
    if isinstance(value, Decimal):
        return finance.money(value)
    if isinstance(value, dict):
        return json.dumps(value, ensure_ascii=False)
    return value


async def export_month(db, month, version):
    from io import BytesIO
    from zipfile import ZIP_DEFLATED, ZipFile

    end = (month.replace(day=28) + timedelta(days=4)).replace(day=1)
    queries = {
        "ventes": (Sale, Sale.realized_on, "id reference source realized_on total"),
        "factures-avoirs": (Document, Document.issued_on, "id sale_id original_id kind source number issued_on total tax_breakdown replacement"),
        "reglements-clients": (Movement, Movement.effective_on, "id sale_id original_id kind method effective_on amount direction reference"),
        "depenses": (Expense, Expense.effective_on, "id supplier_id original_id reference category effective_on due_on total attachment_id"),
        "reglements-fournisseurs": (Movement, Movement.effective_on, "id expense_id original_id kind method effective_on amount direction reference"),
        "caisse": (CashSession, CashSession.closed_on, "id opened_on closed_on opening expected counted difference"),
        "mouvements-caisse": (Movement, Movement.effective_on, "id cash_session_id kind method effective_on amount direction reference"),
        "rapprochements": (Settlement, Settlement.effective_on, "id movement_id reference effective_on gross fees attachment_id"),
        "soldes-ouverture": (Sale, Sale.reviewed_on, "id reference source reviewed_on legacy_status total opening_amount"),
    }
    buffer = BytesIO()
    summary_rows = []
    with ZipFile(buffer, "w", ZIP_DEFLATED) as archive:
        for filename, (model, dated, column_names) in queries.items():
            columns = column_names.split()
            statement = select(*(getattr(model, name) for name in columns)).where(dated >= month, dated < end).order_by(dated, model.id)
            for column in ("sale_id", "expense_id", "cash_session_id"):
                if column in columns and model is Movement:
                    statement = statement.where(getattr(Movement, column).is_not(None))
            if filename == "ventes":
                statement = statement.where(Sale.legacy_status.is_(None))
            rows = (await db.execute(statement)).all()
            output = StringIO(newline="")
            writer = csv.writer(output, delimiter=";")
            writer.writerow(columns)
            for row in rows:
                writer.writerow([csv_cell(value) for value in row])
            archive.writestr(filename + ".csv", output.getvalue().encode("utf-8-sig"))
            totals = {column: ZERO for column in ("total", "amount", "gross", "fees", "difference", "opening_amount") if column in columns}
            for row in rows:
                values = row._mapping
                for column in totals:
                    sign = values.get("direction", 1) if column == "amount" else 1
                    if column == "total" and (values.get("kind") == "credit" or filename == "depenses" and values.get("original_id")):
                        sign = -1
                    totals[column] += (values[column] or ZERO) * sign
            if totals:
                summary_rows.extend((filename, len(rows), column, finance.money(total)) for column, total in totals.items())
            else:
                summary_rows.append((filename, len(rows), "", ""))
        output = StringIO(newline="")
        writer = csv.writer(output, delimiter=";")
        writer.writerow(["format", "revision", "debut_inclus", "fin_exclue", "journal", "nombre_lignes", "colonne", "total_tnd"])
        writer.writerows((1, version, month, end, *row) for row in summary_rows)
        archive.writestr("recapitulatif.csv", output.getvalue().encode("utf-8-sig"))
    return buffer.getvalue()


@router.get("/periods")
async def periods(ctx: Ctx):
    ctx.require(SENIOR)
    rows = (await ctx.db.scalars(select(Period).order_by(Period.month.desc()).limit(60))).all()
    return [finance.fields(row, "month closed version reason") for row in rows]


@router.post("/periods/{month}/close")
@action("period.close", SENIOR)
async def close_period(month: date, data: schema.PeriodInput, ctx: Ctx):
    month_start(month)
    end = (month.replace(day=28) + timedelta(days=4)).replace(day=1)
    if end > finance.today():
        finance.conflict("ClÃ´turez un mois terminÃ©.")
    row = await ctx.db.get(Period, month)
    if row and row.closed:
        finance.conflict("Cette pÃ©riode est dÃ©jÃ  clÃ´turÃ©e.")
    active = await ctx.db.scalar(select(CashSession.id).where(CashSession.opened_on < end, CashSession.closed_on.is_(None)).limit(1))
    if active:
        finance.conflict("ClÃ´turez la caisse ouverte avant de figer cette pÃ©riode.")
    to_match = await ctx.db.scalar(select(Movement.id).where(
        *pending_settlements(end - timedelta(days=1))[1],
        Movement.effective_on >= month, Movement.effective_on < end,
    ).limit(1))
    if to_match and not data.reason:
        finance.conflict("Des remises du mois restent Ã  rapprocher. Rapprochez-les ou indiquez le motif de clÃ´ture.")
    if not row:
        row = Period(month=month, version=0, closed=False)
        ctx.db.add(row)
    row.version += 1
    row.closed = True
    row.reason = data.reason
    await ctx.db.flush()
    snapshot = Export(month=month, version=row.version, content=await export_month(ctx.db, month, row.version))
    ctx.db.add(snapshot)
    await ctx.db.flush()
    return {"id": snapshot.id, "version": row.version}


@router.post("/periods/{month}/reopen")
@action("period.reopen", SENIOR)
async def reopen_period(month: date, data: schema.PeriodInput, ctx: Ctx):
    row = await finance.need(ctx.db, Period, month_start(month))
    if not row.closed or not data.reason:
        finance.conflict("Indiquez un motif pour rouvrir une pÃ©riode clÃ´turÃ©e.")
    row.closed = False
    row.reason = data.reason
    return {"id": month.isoformat()}


@router.get("/exports")
async def exports(ctx: Ctx, page: Page = 1):
    ctx.require(SENIOR)
    async def serialize(row):
        return finance.fields(row, "id month version created_at")
    return await paginate(ctx.db, select(Export).order_by(Export.month.desc(), Export.version.desc()), page, serialize)


@router.get("/exports/{export_id}")
async def download_export(export_id: int, ctx: Ctx):
    ctx.require(SENIOR)
    row = await ctx.db.scalar(select(Export).where(Export.id == export_id).options(undefer(Export.content)))
    if not row:
        raise HTTPException(404, "Export introuvable.")
    finance.audit(ctx.db, ctx.actor, "export.download", row.id)
    await ctx.db.commit()
    return Response(row.content, media_type="application/zip", headers={
        "Content-Disposition": f'attachment; filename="yemma-{row.month:%Y-%m}-v{row.version}.zip"',
    })


@router.get("/settings")
async def get_settings(ctx: Ctx):
    ctx.require(SENIOR)
    return finance.fields(ctx.config, "cutover paused cash_threshold")


@router.post("/settings")
@action("settings.update", {"manager"})
async def update_settings(data: schema.SettingsInput, ctx: Ctx):
    ctx.config.cash_threshold = data.cash_threshold
    return {"id": ctx.config.id}


@router.get("/roles")
async def list_roles(ctx: Ctx):
    ctx.require({"manager"})
    rows = await ctx.db.execute(select(AdminUser.id, AdminUser.full_name, AdminUser.email, FinanceRole.role).outerjoin(
        FinanceRole, FinanceRole.admin_id == AdminUser.id,
    ).where(AdminUser.is_active.is_(True)).order_by(AdminUser.email))
    return [dict(row._mapping) for row in rows]


@router.post("/roles/{admin_id}")
@action("role.update", {"manager"})
async def update_role(admin_id: int, data: schema.RoleInput, ctx: Ctx):
    admin = await finance.need(ctx.db, AdminUser, admin_id)
    if not admin.is_active or admin_id == ctx.actor:
        finance.conflict("Votre propre rÃ´le et les comptes inactifs ne sont pas modifiables ici.")
    current = await ctx.db.get(FinanceRole, admin_id)
    if data.role:
        if current:
            current.role = data.role
        else:
            ctx.db.add(FinanceRole(admin_id=admin_id, role=data.role))
    elif current:
        await ctx.db.delete(current)
    return {"id": admin_id}


@router.get("/audit")
async def audit_events(ctx: Ctx, page: Page = 1):
    ctx.require(SENIOR)
    async def serialize(row):
        return finance.fields(row, "id admin_id action target reason created_at")
    return await paginate(ctx.db, select(AuditEvent).order_by(AuditEvent.id.desc()), page, serialize)


DEFAULT_CATEGORIES = {
    "ingredients": "MatiÃ¨res premiÃ¨res et ingrÃ©dients", "packaging": "Emballages", "delivery": "Transport et livraison",
    "staff": "Salaires", "rent": "Loyer et charges", "marketing": "Marketing et publicitÃ©",
    "equipment": "MatÃ©riel et Ã©quipements", "hosting": "HÃ©bergement et abonnements", "waste": "Pertes et gaspillage",
    "other": "Autres dÃ©penses", "fees": "Commissions", "utilities": "Ã‰nergie", "maintenance": "Entretien",
}


@router.get("/expense-categories")
async def expense_categories(ctx: Ctx):
    ctx.require(SENIOR)
    custom = await ctx.db.scalars(select(ExpenseCategory.name).order_by(ExpenseCategory.name))
    return {**DEFAULT_CATEGORIES, **{name: name for name in custom}}


@router.post("/expense-categories")
@action("expense.category", SENIOR)
async def new_expense_category(data: schema.ExpenseCategoryInput, ctx: Ctx):
    if any(data.name.casefold() in (key.casefold(), label.casefold()) for key, label in DEFAULT_CATEGORIES.items()):
        finance.conflict("Cette catÃ©gorie existe dÃ©jÃ .")
    current = await ctx.db.scalar(select(ExpenseCategory.name).where(func.lower(ExpenseCategory.name) == data.name.lower()))
    if current:
        finance.conflict("Cette catÃ©gorie existe dÃ©jÃ .")
    ctx.db.add(ExpenseCategory(name=data.name))
    return {"id": data.name}

def journal_entries(through: date):
    signed = Movement.amount * Movement.direction
    treasury = case(
        (Movement.kind == "bank_deposit", ZERO),
        (or_(Movement.method.in_(["cash", "bank"]), Movement.expense_id.is_not(None), Movement.kind == "refund"), signed),
        else_=ZERO,
    )
    movements = select(
        Movement.effective_on.label("day"), Movement.id.label("id"), Movement.kind.label("kind"),
        func.coalesce(Sale.reference, Expense.reference, Movement.reference, "").label("reference"),
        func.coalesce(Expense.category, "").label("category"), Movement.method.label("method"),
        signed.label("amount"), treasury.label("treasury"),
        case((Movement.sale_id.is_not(None), signed), else_=ZERO).label("receipts"),
        case((Movement.expense_id.is_not(None), -signed), else_=ZERO).label("expenses"),
    ).outerjoin(Sale, Movement.sale_id == Sale.id).outerjoin(Expense, Movement.expense_id == Expense.id)
    remittances = select(
        Settlement.effective_on, Settlement.id, func.cast("settlement", Movement.kind.type),
        Settlement.reference, func.cast("fees", Expense.category.type), func.cast("bank", Movement.method.type),
        -Settlement.fees, Settlement.gross - Settlement.fees, func.cast(ZERO, Movement.amount.type), Settlement.fees,
    )
    entries = movements.union_all(remittances).subquery()
    opening = select(CashSession.opening).where(CashSession.opened_on <= through).order_by(CashSession.opened_on, CashSession.id).limit(1).scalar_subquery()
    return entries, opening


@router.get("/journal")
async def journal(start: date, end: date, ctx: Ctx, page: Page = 1):
    ctx.require(SENIOR)
    calendar(start, end)
    entries, opening = journal_entries(end)
    position = (entries.c.day, entries.c.kind, entries.c.id)
    running = (func.sum(entries.c.treasury).over(order_by=position, rows=(None, 0))
               + func.coalesce(opening, ZERO)).label("balance")
    ledger = select(entries, running).where(entries.c.day <= end).subquery()
    query = select(ledger).where(ledger.c.day >= start).order_by(ledger.c.day.desc(), ledger.c.kind.desc(), ledger.c.id.desc())
    rows = (await ctx.db.execute(page_query(query, page))).mappings().all()
    return {"items": [finance.fields(row, "day id kind reference category method amount treasury balance")
                      for row in rows[:PAGE_SIZE]], "has_more": len(rows) > PAGE_SIZE}


async def management_data(start: date, end: date, ctx: Context):
    ctx.require(SENIOR)
    calendar(start, end)
    entries, opening = journal_entries(end)
    cols = entries.c
    interval = cols.day.between(start, end)
    totals = await summary(start, end, ctx)
    daily = (await ctx.db.execute(select(cols.day, func.sum(cols.receipts).label("receipts"), func.sum(cols.expenses).label("expenses"))
             .where(interval).group_by(cols.day).order_by(cols.day))).all()
    grouped = (await ctx.db.execute(select(cols.category, func.sum(cols.expenses).label("expenses"))
               .where(interval, cols.category != "").group_by(cols.category).order_by(cols.category))).all()
    paid = sum((row.expenses for row in daily), ZERO)
    receipts = Decimal(totals["receipts"])
    balance = await ctx.db.scalar(select(func.coalesce(func.sum(cols.treasury), ZERO) + func.coalesce(opening, ZERO))
                                  .where(cols.day <= end))
    result = receipts - paid
    return {**totals, "expenses_paid": finance.money(paid), "result": finance.money(result),
            "margin": finance.money(result / receipts * 100) if receipts > ZERO else None,
            "balance": finance.money(balance), "series": [{**finance.fields(row, "day receipts expenses"),
                "result": finance.money(row.receipts - row.expenses)} for row in daily],
            "categories": [finance.fields(row, "category expenses") for row in grouped]}


@router.get("/management")
async def management(start: date, end: date, ctx: Ctx):
    return await management_data(start, end, ctx)


@router.get("/management/export/{kind}")
async def management_export(kind: str, start: date, end: date, ctx: Ctx):
    from app.services.management_export import render_report

    data = await management_data(start, end, ctx)
    if kind not in {"csv", "xlsx", "pdf"}:
        raise HTTPException(404, "Format indisponible.")
    contents, media = render_report(kind, start, end, data)
    return Response(contents, media_type=media, headers={"Content-Disposition": f'attachment; filename="yemma-gestion-{start}-{end}.{kind}"'})


@router.post("/expenses/{expense_id}/correct")
@action("expense.correct_description", SENIOR)
async def correct_expense(expense_id: int, data: schema.ExpenseCorrectionInput, ctx: Ctx):
    row = await finance.need(ctx.db, Expense, expense_id)
    await finance.check_day(ctx.db, row.effective_on)
    if data.name not in DEFAULT_CATEGORIES:
        await finance.need(ctx.db, ExpenseCategory, data.name)
    if data.name == "waste" and row.category != "waste":
        finance.conflict("Enregistrez uniquement les coÃ»ts de gaspillage distincts dÃ©jÃ  payÃ©s.")
    finance.audit(ctx.db, ctx.actor, "expense.previous_details", row.id,
                  f"{row.category} Â· {row.description or ''}"[:500])
    row.description = data.description
    row.category = data.name
    return {"id": row.id}
