import asyncio
import base64
import csv
from datetime import date, datetime, UTC
from io import BytesIO, StringIO
import os
from uuid import uuid4
from zipfile import ZipFile

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.deps import get_current_admin
from app.db.session import Base, get_db
from app.main import app
from app.models.accounting import FinanceRole, FinanceSettings
from app.models.models import AdminUser, Customer, Order
from app.services import accounting

API = "/api/v1/admin/accounting"
TODAY = date(2026, 6, 8)
PROOF = {"filename": "piece.pdf", "file": base64.b64encode(b"%PDF-1.7\n").decode()}


@pytest_asyncio.fixture
async def api(monkeypatch, tmp_path):
    monkeypatch.setattr(accounting, "today", lambda: TODAY)
    database = os.getenv("YEMMA_TEST_ACCOUNTING_POSTGRES")
    if database:
        # The explicit test connection is isolated in a unique disposable schema.
        schema = "finance_test_" + uuid4().hex
        bootstrap = create_async_engine(database)
        async with bootstrap.begin() as connection:
            await connection.exec_driver_sql(f"CREATE SCHEMA {schema}")
        engine = create_async_engine(database, connect_args={"server_settings": {"search_path": schema}})
    else:
        engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'accounting.sqlite'}")
    sessions = async_sessionmaker(engine, expire_on_commit=False, autoflush=False)
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    async with sessions.begin() as session:
        session.add_all([
            AdminUser(id=admin_id, email=f"{admin_id}@example.test", password_hash="unused", is_active=True)
            for admin_id in (1, 2, 3, 4)
        ])
        await session.flush()
        session.add_all([FinanceSettings(id=1, cutover=date(2026, 6, 1)),
                         FinanceRole(admin_id=1, role="manager"),
                         FinanceRole(admin_id=2, role="cashier"),
                         FinanceRole(admin_id=3, role="accountant")])
        session.add(Customer(id=1, name="Client", phone="21621000000"))
        await session.flush()
        session.add_all([
            Order(id=1, order_number="YM-A", customer_id=1, subtotal=150, delivery_fee=0, total=150,
                  status="pending", payment_status="unpaid", created_at=datetime(2026, 6, 1, tzinfo=UTC)),
            Order(id=3, order_number="YM-C", customer_id=1, subtotal=100, delivery_fee=0, total=100,
                  status="ready", payment_status="unpaid", created_at=datetime(2026, 6, 1, tzinfo=UTC)),
            Order(id=2, order_number="YM-B", customer_id=1, subtotal=100, delivery_fee=0, total=100,
                  status="delivered", payment_status="paid", created_at=datetime(2026, 5, 1, tzinfo=UTC)),
        ])

    async def db_override():
        async with sessions() as session:
            try:
                yield session
            finally:
                await session.rollback()

    from fastapi import Header

    async def admin_override(actor: int = Header(1, alias="X-Test-Actor")):
        return AdminUser(id=actor, email=f"{actor}@example.test", password_hash="unused")

    app.dependency_overrides[get_db] = db_override
    app.dependency_overrides[get_current_admin] = admin_override
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            yield client
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
        if database:
            async with bootstrap.begin() as connection:
                await connection.exec_driver_sql(f"DROP SCHEMA {schema} CASCADE")
            await bootstrap.dispose()


def actor(user=1):
    return {"X-Test-Actor": str(user)}


def dated(day=TODAY, **fields):
    return {"effective_on": str(day), **fields}


async def post(api, path, data, *, code=200, key=None, user=1):
    response = await api.post(API + path, headers={**actor(user), "Idempotency-Key": key or uuid4().hex}, json=data)
    assert response.status_code == code, response.text
    return response.json()


async def get(api, path, *, user=1, code=200):
    response = await api.get(API + path, headers=actor(user))
    assert response.status_code == code, response.text
    return response.json()


@pytest.mark.asyncio
async def test_order_cash_invoice_credit_and_idempotent_mixed_payment(api):
    sale = (await post(api, "/sales", {"order_id": 1}))["id"]
    assert (await post(api, "/sales", {"order_id": 1}))["id"] == sale
    assert (await api.patch("/api/v1/admin/orders/1", json={"status": "delivered"})).status_code == 200
    snapshot = await get(api, f"/sales/{sale}")
    assert (snapshot["realized_on"], snapshot["to_collect"]) == (str(TODAY), "150.000")

    cash = (await post(api, "/cash-sessions", dated(opening="100.000"), user=2))["id"]
    key = uuid4().hex
    payment = dated(payments=[{"amount": "50.001", "method": "cash"},
                              {"amount": "99.999", "method": "card", "reference": "TPE-001"}])
    result = await post(api, f"/sales/{sale}/payments", payment, key=key, user=2)
    assert result == await post(api, f"/sales/{sale}/payments", payment, key=key, user=2)
    await post(api, f"/sales/{sale}/payments", dated(payments=[{"amount": "2.000", "method": "cash"}]),
               key=key, code=409, user=2)
    await post(api, f"/sales/{sale}/payments", dated(payments=[{"amount": "0.001", "method": "cash"}]), code=409, user=2)
    assert (await get(api, f"/cash-sessions/{cash}", user=2))["expected"] == "150.001"
    assert (await api.get("/api/v1/admin/orders/1")).json()["payment_status"] == "paid"

    invoice = (await post(api, "/documents", {"sale_id": sale, "customer_label": "Client"}))["id"]
    tax = {"lines": [{"label": "Ventilation de recette", "base": "135.000", "amount": "15.000"}], "stamp": "0.000"}
    await post(api, f"/documents/{invoice}/register", dated(source="external", number="F-006", tax_breakdown=tax, **PROOF))
    credit = (await post(api, "/documents", {"sale_id": sale, "original_id": invoice, "customer_label": "Client", "total": "10.001"}))["id"]
    await post(api, f"/documents/{credit}/register", dated(source="external", number="AV-006", **PROOF))
    assert (await get(api, f"/sales/{sale}"))["to_refund"] == "10.001"
    await post(api, f"/payments/{result['movements'][0]}/refunds", dated(amount="10.001", reason="Avoir AV-006"))
    assert (await get(api, f"/sales/{sale}"))["to_refund"] == "0.000"
    await post(api, f"/payments/{result['movements'][0]}/refunds", dated(amount="40.001", reason="Test du plafond"), code=409)
    assert (await get(api, f"/cash-sessions/{cash}"))["expected"] == "140.000"
    await post(api, f"/cash-sessions/{cash}/close", dated(counted="137.500"), user=2, code=409)
    assert (await post(api, f"/cash-sessions/{cash}/close", dated(counted="137.500", reason="Écart vérifié")))["difference"] == "-2.500"
    assert (await api.delete("/api/v1/admin/orders/1")).status_code == 409


@pytest.mark.asyncio
async def test_expenses_proof_access_and_frozen_export(api):
    assert (await get(api, "/access", user=4))["role"] is None
    await get(api, "/expenses", user=2, code=403)
    await get(api, "/sales", user=4, code=403)
    supplier = (await post(api, "/suppliers", {"name": "=Matières premières"}, user=3))["id"]
    payload = dated(date(2026, 5, 25), supplier_id=supplier, reference="=FACT-1", category="ingredients", total="72.300", **PROOF)
    expense = (await post(api, "/expenses", payload, user=3))["id"]
    await post(api, "/expenses", payload, code=409)
    await post(api, f"/expenses/{expense}/payments", dated(date(2026, 5, 26), payments=[{
        "amount": "20.300", "method": "bank", "reference": "VIR-1",
    }]), user=3)
    detail = await get(api, f"/expenses/{expense}", user=3)
    assert detail["due"] == "52.000"
    attachment = await api.get(API + f"/attachments/{detail['attachment_id']}", headers=actor(3))
    assert attachment.content == base64.b64decode(PROOF["file"])
    assert attachment.headers["cache-control"] == "no-store"
    assert (await api.get(API + f"/attachments/{detail['attachment_id']}", headers=actor(2))).status_code == 403

    legacy = (await post(api, "/sales", {"order_id": 2}))["id"]
    assert (await get(api, f"/sales/{legacy}"))["legacy_status"] == "paid"
    await post(api, f"/sales/{legacy}/payments", dated(payments=[{"amount": "2.000", "method": "cash"}]), code=409)
    await post(api, f"/sales/{legacy}/review", dated(amount_due="0.000", reason="Soldé sur justificatif d’origine"))
    assert (await get(api, f"/sales/{legacy}"))["net"] == "0.000"

    export = (await post(api, "/periods/2026-05-01/close", {}, user=3))["id"]
    dated_payment = dated(date(2026, 5, 30), payments=[{"amount": "1.000", "method": "bank", "reference": "VIR-2"}])
    await post(api, f"/expenses/{expense}/payments", dated_payment, code=409, user=3)
    archive = await api.get(API + f"/exports/{export}", headers=actor(3))
    with ZipFile(BytesIO(archive.content)) as files:
        contents = files.read("depenses.csv").decode("utf-8-sig")
        assert list(csv.DictReader(StringIO(contents), delimiter=";"))[0]["reference"] == "'=FACT-1"
    await post(api, "/periods/2026-05-01/reopen", {"reason": "Relevé reçu en retard"}, user=3)
    await post(api, f"/expenses/{expense}/payments", dated_payment, user=3)
    assert (await post(api, "/periods/2026-05-01/close", {}, user=3))["version"] == 2
    assert (await api.get(API + f"/exports/{export}", headers=actor(3))).content == archive.content


@pytest.mark.asyncio
async def test_reconciliation_and_summary(api):
    sale = (await post(api, "/sales", dated(source="on_site", reference="POS-1", label="Vente du jour", total="100.000")))["id"]
    payment = await post(api, f"/sales/{sale}/payments", dated(payments=[{"amount": "100.000", "method": "card", "reference": "TPE-2"}]))
    movement = payment["movements"][0]
    await post(api, "/settlements", dated(movement_id=movement, reference="REMISE-2", gross="100.000", fees="2.000", **PROOF), user=3)
    assert (await get(api, "/settlement-candidates"))["items"] == []
    assert (await get(api, "/settlements"))["items"][0]["net"] == "98.000"
    summary = await get(api, f"/summary?start={TODAY}&end={TODAY}")
    assert {key: summary[key] for key in ("sales", "receipts", "fees", "receivable")} == {
        "sales": "100.000", "receipts": "100.000", "fees": "2.000", "receivable": "0.000",
    }
    assert summary["treasury_change"] == "98.000"
    assert summary["in_transit"] == "0.000"


@pytest.mark.asyncio
async def test_linked_external_sale_and_supplier_credit(api):
    sale = (await post(api, "/sales", dated(source="platform", reference="PL-150", label="Vente du jour", total="150.000")))["id"]
    await post(api, f"/sales/{sale}/link-order", {"order_id": 1})
    assert (await post(api, "/sales", {"order_id": 1}))["id"] == sale
    assert (await api.patch("/api/v1/admin/orders/1", json={"status": "delivered"})).status_code == 200
    assert (await get(api, f"/summary?start={TODAY}&end={TODAY}"))["sales"] == "150.000"

    supplier = (await post(api, "/suppliers", {"name": "Fournisseur"}))["id"]
    expense = (await post(api, "/expenses", dated(supplier_id=supplier, reference="DEP-100", category="ingredients", total="100.000", **PROOF)))["id"]
    payment = await post(api, f"/expenses/{expense}/payments", dated(payments=[{"amount": "100.000", "method": "bank", "reference": "FOUR-100"}]))
    await post(api, f"/expenses/{expense}/credits", dated(total="5.000", reference="AV-005", reason="Ajustement", **PROOF))
    assert (await get(api, f"/expenses/{expense}"))["to_refund"] == "5.000"
    await post(api, f"/payments/{payment['movements'][0]}/refunds", dated(amount="5.000", reference="REST-005", reason="Avoir fournisseur"))
    assert (await get(api, f"/expenses/{expense}"))["to_refund"] == "0.000"


@pytest.mark.asyncio
async def test_postgres_prevents_concurrent_duplicate_receipts(api):
    if not os.getenv("YEMMA_TEST_ACCOUNTING_POSTGRES"):
        pytest.skip("PostgreSQL dedicated test connection required")
    sale = (await post(api, "/sales", {"order_id": 1}))["id"]
    path = API + f"/sales/{sale}/payments"
    payload = dated(payments=[{"amount": "150.000", "method": "bank", "reference": "VIR-SAME"}])
    responses = await asyncio.gather(*[
        api.post(path, headers={"Idempotency-Key": uuid4().hex}, json=payload) for _ in range(2)
    ])
    assert sorted(response.status_code for response in responses) == [200, 409]
    assert len((await get(api, f"/sales/{sale}"))["movements"]) == 1


@pytest.mark.asyncio
async def test_postgres_serializes_closing_cash_with_new_receipt(api):
    if not os.getenv("YEMMA_TEST_ACCOUNTING_POSTGRES"):
        pytest.skip("PostgreSQL dedicated test connection required")
    sale = (await post(api, "/sales", {"order_id": 1}))["id"]
    session = (await post(api, "/cash-sessions", dated(opening="100.000")))["id"]
    payload = dated(payments=[{"amount": "30.000", "method": "cash"}])
    result, closed = await asyncio.gather(
        api.post(f"{API}/sales/{sale}/payments", headers={"Idempotency-Key": uuid4().hex}, json=payload),
        api.post(f"{API}/cash-sessions/{session}/close", headers={"Idempotency-Key": uuid4().hex},
                 json=dated(counted="100.000", reason="Comptage concurrent de recette")),
    )
    assert closed.status_code == 200, closed.text
    assert result.status_code in {200, 409}, result.text
    cash = await get(api, f"/cash-sessions/{session}")
    assert cash["expected"] == ("130.000" if result.status_code == 200 else "100.000")
    assert len(cash["movements"]) == int(result.status_code == 200)


@pytest.mark.asyncio
async def test_management_order_payment_and_direct_expense(api):
    path = "/orders/1/payments"
    payment = dated(payments=[{"amount": "25.500", "method": "bank", "reference": "TEST-CMD"}])
    key = uuid4().hex
    assert await post(api, path, payment, key=key) == await post(api, path, payment, key=key)
    orders = (await api.get("/api/v1/admin/orders")).json()
    order = next(row for row in orders if row["id"] == 1)
    assert order["finance_payment"] == "partial"
    assert order["finance_remaining"] == "124.500"
    await post(api, "/expense-categories", {"name": "Publicité locale"})
    expense = dated(reference="TEST-DEP", category="Publicité locale", description="Campagne", total="5.250",
                    payment={"amount": "5.250", "method": "bank", "reference": "D-REF"})
    await post(api, "/expenses", expense)
    await post(api, "/expenses", expense, code=409)
    query = f"?start={TODAY}&end={TODAY}"
    report = await get(api, "/management" + query)
    assert report["receipts"] == "25.500" and report["expenses_paid"] == "5.250"
    assert report["result"] == report["balance"] == "20.250"
    journal = await get(api, "/journal" + query)
    assert journal["items"][0]["balance"] == "20.250"
    export = await api.get(API + "/management/export/csv" + query)
    assert export.status_code == 200 and "20.250" in export.text


@pytest.mark.asyncio
async def test_quick_sale_records_payment_atomically(api):
    sale = dated(source="on_site", label="Repas", total="20.750",
                 payment={"amount": "20.750", "method": "bank", "reference": "QUICK-1"})
    key = uuid4().hex
    recorded = await post(api, "/sales", sale, key=key)
    assert await post(api, "/sales", sale, key=key) == recorded
    detail = await get(api, f"/sales/{recorded['id']}")
    assert detail["reference"].startswith("VENTE-")
    assert detail["to_collect"] == "0.000"
    assert len(detail["movements"]) == 1
    await post(api, "/sales", dated(source="on_site", label="En espèces", total="5.000",
                                   payment={"amount": "5.000", "method": "cash"}), code=409)
    rows = (await get(api, "/sales"))["items"]
    assert len(rows) == 1


@pytest.mark.asyncio
async def test_service_deposit_expense_and_final_payment(api):
    path = "/orders/3/payments"
    first = dated(payments=[{"amount": "40.000", "method": "bank", "reference": "ACOMPTE"}])
    key = uuid4().hex
    assert await post(api, path, first, key=key) == await post(api, path, first, key=key)
    orders = (await api.get("/api/v1/admin/orders")).json()
    order = next(row for row in orders if row["id"] == 3)
    assert (order["finance_remaining"], order["finance_payment"]) == ("60.000", "partial")
    await post(api, "/expenses", dated(reference="DEP-15", description="Ingrédients", category="other",
               total="15.000", payment={"amount": "15.000", "method": "bank", "reference": "FOURNISSEUR"}))
    report_path = f"/management?start={TODAY}&end={TODAY}"
    report = await get(api, report_path)
    assert (report["receipts"], report["expenses_paid"], report["result"]) == ("40.000", "15.000", "25.000")
    await post(api, path, dated(payments=[{"amount": "60.000", "method": "bank", "reference": "SOLDE"}]))
    assert (await get(api, report_path))["receipts"] == "100.000"
