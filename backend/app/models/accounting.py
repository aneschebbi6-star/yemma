from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, JSON, LargeBinary, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base
from app.models.models import utcnow

MONEY = Numeric(14, 3)


class FinanceSettings(Base):
    __tablename__ = "finance_settings"
    id: Mapped[int] = mapped_column(primary_key=True)
    cutover: Mapped[date | None]
    paused: Mapped[bool] = mapped_column(default=False)
    cash_threshold: Mapped[Decimal] = mapped_column(MONEY, default=Decimal("1.000"))


class FinanceRole(Base):
    __tablename__ = "finance_roles"
    __table_args__ = (CheckConstraint("role IN ('manager', 'cashier', 'accountant')", name="finance_valid_role"),)
    admin_id: Mapped[int] = mapped_column(ForeignKey("admin_users.id", ondelete="RESTRICT"), primary_key=True)
    role: Mapped[str] = mapped_column(String(20))


class Sale(Base):
    __tablename__ = "finance_sales"
    __table_args__ = (
        UniqueConstraint("source", "reference", name="finance_sale_source_reference"),
        CheckConstraint("total > 0", name="finance_sale_positive"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int | None] = mapped_column(ForeignKey("orders.id", ondelete="RESTRICT"), unique=True)
    quote_id: Mapped[int | None] = mapped_column(ForeignKey("quote_requests.id", ondelete="RESTRICT"))
    source: Mapped[str] = mapped_column(String(24))
    reference: Mapped[str] = mapped_column(String(120))
    label: Mapped[str] = mapped_column(String(200))
    total: Mapped[Decimal] = mapped_column(MONEY)
    lines: Mapped[list] = mapped_column(JSON, default=list)
    created_on: Mapped[date]
    realized_on: Mapped[date | None] = mapped_column(index=True)
    due_on: Mapped[date | None]
    cancelled_on: Mapped[date | None]
    legacy_status: Mapped[str | None] = mapped_column(String(20))
    reviewed_on: Mapped[date | None]
    opening_amount: Mapped[Decimal | None] = mapped_column(MONEY)


class Supplier(Base):
    __tablename__ = "finance_suppliers"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(180), unique=True)


class Attachment(Base):
    __tablename__ = "finance_attachments"
    id: Mapped[int] = mapped_column(primary_key=True)
    filename: Mapped[str] = mapped_column(String(180))
    content_type: Mapped[str] = mapped_column(String(40))
    content: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)


class ExpenseCategory(Base):
    __tablename__ = "finance_categories"
    name: Mapped[str] = mapped_column(String(60), primary_key=True)


class Expense(Base):
    __tablename__ = "finance_expenses"
    __table_args__ = (
        UniqueConstraint("supplier_id", "reference", name="finance_unique_expense"),
        CheckConstraint("total > 0", name="finance_expense_positive"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    original_id: Mapped[int | None] = mapped_column(ForeignKey("finance_expenses.id", ondelete="RESTRICT"), index=True)
    supplier_id: Mapped[int | None] = mapped_column(ForeignKey("finance_suppliers.id", ondelete="RESTRICT"))
    attachment_id: Mapped[int | None] = mapped_column(ForeignKey("finance_attachments.id", ondelete="RESTRICT"))
    reference: Mapped[str] = mapped_column(String(120))
    description: Mapped[str | None] = mapped_column(String(500))
    category: Mapped[str] = mapped_column(String(60))
    effective_on: Mapped[date] = mapped_column(index=True)
    due_on: Mapped[date | None]
    total: Mapped[Decimal] = mapped_column(MONEY)


class CashSession(Base):
    __tablename__ = "finance_cash_sessions"
    id: Mapped[int] = mapped_column(primary_key=True)
    opened_by: Mapped[int] = mapped_column(ForeignKey("admin_users.id", ondelete="RESTRICT"))
    opened_on: Mapped[date]
    opening: Mapped[Decimal] = mapped_column(MONEY)
    closed_on: Mapped[date | None]
    counted: Mapped[Decimal | None] = mapped_column(MONEY)
    expected: Mapped[Decimal | None] = mapped_column(MONEY)
    difference: Mapped[Decimal | None] = mapped_column(MONEY)
    reason: Mapped[str | None] = mapped_column(String(500))


class Movement(Base):
    __tablename__ = "finance_movements"
    __table_args__ = (
        CheckConstraint("amount > 0 AND direction IN (-1, 1)", name="finance_valid_movement"),
        CheckConstraint("sale_id IS NULL OR expense_id IS NULL", name="finance_single_movement_target"),
        UniqueConstraint("method", "reference", name="finance_movement_method_reference"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    sale_id: Mapped[int | None] = mapped_column(ForeignKey("finance_sales.id", ondelete="RESTRICT"), index=True)
    expense_id: Mapped[int | None] = mapped_column(ForeignKey("finance_expenses.id", ondelete="RESTRICT"), index=True)
    cash_session_id: Mapped[int | None] = mapped_column(ForeignKey("finance_cash_sessions.id", ondelete="RESTRICT"), index=True)
    original_id: Mapped[int | None] = mapped_column(ForeignKey("finance_movements.id", ondelete="RESTRICT"), index=True)
    kind: Mapped[str] = mapped_column(String(24))
    method: Mapped[str] = mapped_column(String(20))
    effective_on: Mapped[date] = mapped_column(index=True)
    amount: Mapped[Decimal] = mapped_column(MONEY)
    direction: Mapped[int]
    reference: Mapped[str | None] = mapped_column(String(120))
    reason: Mapped[str | None] = mapped_column(String(500))


class Settlement(Base):
    __tablename__ = "finance_settlements"
    __table_args__ = (UniqueConstraint("movement_id", "reference", name="finance_settlement_reference"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    movement_id: Mapped[int] = mapped_column(ForeignKey("finance_movements.id", ondelete="RESTRICT"), index=True)
    attachment_id: Mapped[int] = mapped_column(ForeignKey("finance_attachments.id", ondelete="RESTRICT"))
    reference: Mapped[str] = mapped_column(String(120))
    effective_on: Mapped[date] = mapped_column(index=True)
    gross: Mapped[Decimal] = mapped_column(MONEY)
    fees: Mapped[Decimal] = mapped_column(MONEY)


class Document(Base):
    __tablename__ = "finance_documents"
    __table_args__ = (UniqueConstraint("source", "number", name="finance_document_source_number"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    sale_id: Mapped[int] = mapped_column(ForeignKey("finance_sales.id", ondelete="RESTRICT"), index=True)
    original_id: Mapped[int | None] = mapped_column(ForeignKey("finance_documents.id", ondelete="RESTRICT"), index=True)
    attachment_id: Mapped[int | None] = mapped_column(ForeignKey("finance_attachments.id", ondelete="RESTRICT"))
    kind: Mapped[str] = mapped_column(String(12))
    source: Mapped[str | None] = mapped_column(String(40))
    number: Mapped[str | None] = mapped_column(String(120))
    issued_on: Mapped[date | None] = mapped_column(index=True)
    customer_label: Mapped[str] = mapped_column(String(200))
    total: Mapped[Decimal] = mapped_column(MONEY)
    lines: Mapped[list] = mapped_column(JSON, default=list)
    tax_breakdown: Mapped[dict | None] = mapped_column(JSON)
    voided_on: Mapped[date | None]
    replacement: Mapped[bool] = mapped_column(default=False)


class Period(Base):
    __tablename__ = "finance_periods"
    month: Mapped[date] = mapped_column(primary_key=True)
    closed: Mapped[bool]
    version: Mapped[int]
    reason: Mapped[str | None] = mapped_column(String(500))


class Export(Base):
    __tablename__ = "finance_exports"
    __table_args__ = (UniqueConstraint("month", "version", name="finance_export_version"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    month: Mapped[date] = mapped_column(ForeignKey("finance_periods.month", ondelete="RESTRICT"))
    version: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    content: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)


class AuditEvent(Base):
    __tablename__ = "finance_audit_events"
    id: Mapped[int] = mapped_column(primary_key=True)
    admin_id: Mapped[int] = mapped_column(ForeignKey("admin_users.id", ondelete="RESTRICT"))
    action: Mapped[str] = mapped_column(String(48))
    target: Mapped[str] = mapped_column(String(120))
    reason: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class FinanceRequest(Base):
    __tablename__ = "finance_requests"
    admin_id: Mapped[int] = mapped_column(ForeignKey("admin_users.id", ondelete="RESTRICT"), primary_key=True)
    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    fingerprint: Mapped[str] = mapped_column(String(64))
    result: Mapped[dict] = mapped_column(JSON)
