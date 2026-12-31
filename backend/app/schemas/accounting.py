from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints


def decimal_string(value):
    if not isinstance(value, str) or not value.isascii() or not value.replace(".", "", 1).isdigit():
        raise ValueError("Montant décimal attendu.")
    return value


Money = Annotated[Decimal, BeforeValidator(decimal_string), Field(ge=0, max_digits=14, decimal_places=3)]
PositiveMoney = Annotated[Money, Field(gt=0)]
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=180)]
Reason = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
Method = Literal["cash", "card", "bank", "online", "courier"]
Role = Literal["manager", "accountant", "cashier"]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class PaymentLine(Input):
    amount: PositiveMoney
    method: Method
    reference: ShortText | None = None


class SaleInput(Input):
    payment: PaymentLine | None = None
    order_id: int | None = Field(default=None, gt=0)
    quote_id: int | None = Field(default=None, gt=0)
    source: Literal["on_site", "takeaway", "phone", "event", "platform"] | None = None
    reference: ShortText | None = None
    label: Label | None = None
    total: PositiveMoney | None = None
    effective_on: date | None = None
    due_on: date | None = None


class DateInput(Input):
    effective_on: date


class ReviewInput(DateInput):
    amount_due: Money
    reason: Reason


class LinkOrderInput(Input):
    order_id: int = Field(gt=0)


class ReasonInput(DateInput):
    reason: Reason


class PaymentInput(DateInput):
    payments: list[PaymentLine] = Field(min_length=1, max_length=5)


class RefundInput(ReasonInput):
    amount: PositiveMoney
    reference: ShortText | None = None


class SupplierInput(Input):
    name: Label


class ExpenseCategoryInput(Input):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]


class ExpenseInput(DateInput):
    supplier_id: int | None = Field(default=None, gt=0)
    reference: ShortText
    description: Reason | None = None
    category: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
    total: PositiveMoney
    due_on: date | None = None
    file: str | None = Field(default=None, min_length=1, max_length=5_592_408)
    filename: Label | None = None
    payment: PaymentLine | None = None


class ExpenseCreditInput(DateInput):
    reference: ShortText
    total: PositiveMoney
    reason: Reason
    file: str = Field(min_length=1, max_length=5_592_408)
    filename: Label


class OpeningInput(DateInput):
    opening: Money


class CashInput(ReasonInput):
    kind: Literal["deposit", "bank_deposit", "adjustment_in", "adjustment_out"]
    amount: PositiveMoney


class ClosingInput(DateInput):
    counted: Money
    reason: Reason | None = None


class SettlementInput(DateInput):
    movement_id: int = Field(gt=0)
    reference: ShortText
    gross: PositiveMoney
    fees: Money
    file: str = Field(min_length=1, max_length=5_592_408)
    filename: Label


class DraftInput(Input):
    sale_id: int = Field(gt=0)
    customer_label: Label
    original_id: int | None = Field(default=None, gt=0)
    total: PositiveMoney | None = None


class TaxLine(Input):
    label: ShortText
    base: Money
    amount: Money


class TaxBreakdown(Input):
    lines: list[TaxLine] = Field(min_length=1, max_length=20)
    stamp: Money


class DocumentInput(DateInput):
    source: Literal["el_fatoora", "external"]
    number: ShortText
    file: str = Field(min_length=1, max_length=5_592_408)
    filename: Label
    tax_breakdown: TaxBreakdown | None = None


class PeriodInput(Input):
    reason: Reason | None = None


class RoleInput(Input):
    role: Role | None


class SettingsInput(Input):
    cash_threshold: Money


class ExpenseCorrectionInput(ExpenseCategoryInput):
    description: Reason
    reason: Reason
