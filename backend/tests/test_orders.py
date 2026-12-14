import pytest
import pytest_asyncio
from decimal import Decimal
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession

from app.main import app
from app.db.session import Base, get_db
from app.core.deps import get_current_admin
from app.models import AdminUser, Category, DeliveryZone, Order, Product, ProductVariant, UnitEnum
from app.core.config import get_settings

TEST_DATABASE_URL = "sqlite+aiosqlite:///:memory:"

@pytest_asyncio.fixture(scope="function")
async def test_session():
    engine = create_async_engine(TEST_DATABASE_URL, echo=False)
    async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        
    async with async_session() as session:
        yield session
        
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()

@pytest_asyncio.fixture(scope="function")
async def client(test_session: AsyncSession):
    async def override_get_db():
        yield test_session

    async def override_admin():
        return AdminUser(id=1, email="admin@example.test", password_hash="unused")

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_admin] = override_admin
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()

@pytest.mark.asyncio
async def test_pricing_calculation_and_order_flow(test_session: AsyncSession, client: AsyncClient):
    # Setup Category & Product & Variant & Zone
    cat = Category(name="Pastillas", slug="pastillas", is_active=True)
    test_session.add(cat)
    await test_session.flush()

    prod = Product(
        name="Pastilla Poulet",
        slug="pastilla-poulet",
        category_id=cat.id,
        is_published=True,
        is_available=True,
    )
    test_session.add(prod)
    await test_session.flush()

    variant = ProductVariant(
        product_id=prod.id,
        name="Individuelle",
        price=Decimal("20.000"),
        unit=UnitEnum.portion,
        is_available=True,
    )
    test_session.add(variant)

    zone = DeliveryZone(name="La Marsa", fee=Decimal("7.000"), is_active=True)
    test_session.add(zone)
    await test_session.commit()

    # Pass order
    order_data = {
        "customer_name": "Karim Ben Salem",
        "customer_phone": "21698123456",
        "delivery_zone_id": zone.id,
        "delivery_address": "Résidence Les Pins, La Marsa",
        "items": [
            {
                "variant_id": variant.public_id,
                "quantity": 2,
            }
        ],
    }

    response = await client.post("/api/v1/orders", json=order_data)
    assert response.status_code == 201
    data = response.json()

    assert data["order_number"].startswith("YM-")
    assert float(data["subtotal"]) == 40.0
    assert float(data["delivery_fee"]) == 7.0
    assert float(data["total"]) == 47.0
    assert len(data["items"]) == 1
    assert data["items"][0]["quantity"] == 2
    assert float(data["items"][0]["unit_price"]) == 20.0
    assert float(data["items"][0]["line_total"]) == 40.0


@pytest.mark.asyncio
async def test_admin_order_crud_and_tracked_stock(client, test_session: AsyncSession):
    product = Product(
        name="Tajine test",
        slug="tajine-admin-test",
        is_published=True,
        is_available=True,
    )
    test_session.add(product)
    await test_session.flush()
    variant = ProductVariant(
        product_id=product.id,
        name="Portion",
        price=Decimal("25.000"),
        unit=UnitEnum.personne,
        is_available=True,
        track_stock=True,
        stock_quantity=5,
    )
    zone = DeliveryZone(name="Test zone", fee=Decimal("4.000"), is_active=True)
    test_session.add_all([variant, zone])
    await test_session.commit()

    payload = {
        "customer_name": "Client Test",
        "customer_phone": "21698123456",
        "customer_email": "client@example.test",
        "delivery_zone_id": zone.id,
        "delivery_address": "Adresse de test",
        "items": [{"variant_id": variant.public_id, "quantity": 2}],
        "desired_date": None,
        "notes": "Sans piment",
        "internal_notes": "Commande de vérification",
        "status": "pending",
        "payment_status": "unpaid",
    }
    created_response = await client.post("/api/v1/admin/orders", json=payload)
    assert created_response.status_code == 201, created_response.text
    created = created_response.json()
    assert created["total"] == 54.0
    assert created["items"][0]["variant_id"] == variant.id
    await test_session.refresh(variant)
    assert variant.stock_quantity == 3

    detail = await client.get(f"/api/v1/admin/orders/{created['id']}")
    assert detail.status_code == 200
    assert detail.json()["customer"]["phone"] == payload["customer_phone"]

    revised = payload | {
        "customer_name": "Client Modifié",
        "items": [{"variant_id": variant.public_id, "quantity": 3}],
        "internal_notes": "Quantité confirmée",
    }
    updated_response = await client.put(
        f"/api/v1/admin/orders/{created['id']}", json=revised
    )
    assert updated_response.status_code == 200, updated_response.text
    updated = updated_response.json()
    assert updated["customer"]["name"] == "Client Modifié"
    assert updated["subtotal"] == 75.0
    assert updated["total"] == 79.0
    await test_session.refresh(variant)
    assert variant.stock_quantity == 2

    cancelled = await client.patch(
        f"/api/v1/admin/orders/{created['id']}",
        json={"status": "cancelled", "internal_notes": "Annulée"},
    )
    assert cancelled.status_code == 200
    await test_session.refresh(variant)
    assert variant.stock_quantity == 5

    reactivated = revised | {"status": "confirmed"}
    reactivated_response = await client.put(
        f"/api/v1/admin/orders/{created['id']}", json=reactivated
    )
    assert reactivated_response.status_code == 200, reactivated_response.text
    await test_session.refresh(variant)
    assert variant.stock_quantity == 2

    forbidden_delete = await client.delete(f"/api/v1/admin/orders/{created['id']}")
    assert forbidden_delete.status_code == 409

    cancelled_again = await client.patch(
        f"/api/v1/admin/orders/{created['id']}",
        json={"status": "cancelled"},
    )
    assert cancelled_again.status_code == 200
    deleted = await client.delete(f"/api/v1/admin/orders/{created['id']}")
    assert deleted.status_code == 204
    await test_session.refresh(variant)
    assert variant.stock_quantity == 5
    assert await test_session.get(Order, created["id"]) is None


@pytest.mark.asyncio
async def test_admin_order_cannot_edit_items_after_processing(client, test_session: AsyncSession):
    product = Product(
        name="Pastilla test",
        slug="pastilla-admin-processed",
        is_published=True,
        is_available=True,
    )
    test_session.add(product)
    await test_session.flush()
    variant = ProductVariant(
        product_id=product.id,
        name="Portion",
        price=Decimal("12.000"),
        unit=UnitEnum.personne,
        is_available=True,
    )
    test_session.add(variant)
    await test_session.commit()

    payload = {
        "customer_name": "Client Test",
        "customer_phone": "21698123457",
        "items": [{"variant_id": variant.public_id, "quantity": 1}],
        "status": "confirmed",
        "payment_status": "unpaid",
    }
    created = await client.post("/api/v1/admin/orders", json=payload)
    assert created.status_code == 201, created.text

    update_payload = payload | {
        "items": [{"variant_id": variant.public_id, "quantity": 2}]
    }
    updated = await client.put(
        f"/api/v1/admin/orders/{created.json()['id']}", json=update_payload
    )
    assert updated.status_code == 409
    assert "confirmation" in updated.json()["detail"]


@pytest.mark.asyncio
async def test_cancellation_respects_reserved_stock_snapshot(client, test_session: AsyncSession):
    product = Product(
        name="Couscous test",
        slug="couscous-stock-snapshot",
        is_published=True,
        is_available=True,
    )
    test_session.add(product)
    await test_session.flush()
    untracked_variant = ProductVariant(
        product_id=product.id,
        name="Sans suivi initial",
        price=Decimal("18.000"),
        unit=UnitEnum.personne,
        is_available=True,
        track_stock=False,
        stock_quantity=10,
    )
    tracked_variant = ProductVariant(
        product_id=product.id,
        name="Avec suivi initial",
        price=Decimal("22.000"),
        unit=UnitEnum.personne,
        is_available=True,
        track_stock=True,
        stock_quantity=10,
    )
    test_session.add_all([untracked_variant, tracked_variant])
    await test_session.commit()

    # 1. Sale with track_stock=False leaves stock at 10; enabling track_stock later must NOT create 12 on cancel
    order1_res = await client.post(
        "/api/v1/admin/orders",
        json={
            "customer_name": "Client 1",
            "customer_phone": "21698111111",
            "items": [{"variant_id": untracked_variant.public_id, "quantity": 2}],
            "status": "pending",
            "payment_status": "unpaid",
        },
    )
    assert order1_res.status_code == 201
    await test_session.refresh(untracked_variant)
    assert untracked_variant.stock_quantity == 10

    untracked_variant.track_stock = True
    await test_session.commit()

    cancel1 = await client.patch(
        f"/api/v1/admin/orders/{order1_res.json()['id']}",
        json={"status": "cancelled"},
    )
    assert cancel1.status_code == 200
    await test_session.refresh(untracked_variant)
    assert untracked_variant.stock_quantity == 10

    # 2. Sale with track_stock=True deducts 2 -> 8; disabling track_stock later must STILL restore 2 -> 10 on cancel
    order2_res = await client.post(
        "/api/v1/admin/orders",
        json={
            "customer_name": "Client 2",
            "customer_phone": "21698222222",
            "items": [{"variant_id": tracked_variant.public_id, "quantity": 2}],
            "status": "pending",
            "payment_status": "unpaid",
        },
    )
    assert order2_res.status_code == 201
    await test_session.refresh(tracked_variant)
    assert tracked_variant.stock_quantity == 8

    tracked_variant.track_stock = False
    await test_session.commit()

    cancel2 = await client.patch(
        f"/api/v1/admin/orders/{order2_res.json()['id']}",
        json={"status": "cancelled"},
    )
    assert cancel2.status_code == 200
    await test_session.refresh(tracked_variant)
    assert tracked_variant.stock_quantity == 10


@pytest.mark.asyncio
async def test_idempotency_contact_snapshots_concurrency_and_transitions(
    client, test_session: AsyncSession
):
    product = Product(
        name="Msemen test",
        slug="msemen-audit-test",
        is_published=True,
        is_available=True,
    )
    test_session.add(product)
    await test_session.flush()
    variant = ProductVariant(
        product_id=product.id,
        name="10 cm",
        price=Decimal("3.000"),
        unit=UnitEnum.piece,
        is_available=True,
        track_stock=True,
        stock_quantity=10,
    )
    test_session.add(variant)
    await test_session.commit()

    # 1. Idempotency: duplicate submission with same idempotency_key deducts stock once
    payload = {
        "customer_name": "Amira Ben Ali",
        "customer_phone": "21699111222",
        "customer_email": "amira@example.test",
        "items": [{"variant_id": variant.public_id, "quantity": 2}],
        "status": "pending",
        "payment_status": "unpaid",
        "idempotency_key": "idem-order-1",
    }
    first = await client.post("/api/v1/admin/orders", json=payload)
    second = await client.post("/api/v1/admin/orders", json=payload)
    assert first.status_code == 201
    assert second.status_code == 201
    assert first.json()["id"] == second.json()["id"]
    await test_session.refresh(variant)
    assert variant.stock_quantity == 8

    # 2. New order with same phone but different name must NOT alter first order's snapshot
    third = await client.post(
        "/api/v1/admin/orders",
        json={
            "customer_name": "Sonia Ben Ali",
            "customer_phone": "21699111222",
            "customer_email": "sonia@example.test",
            "items": [{"variant_id": variant.public_id, "quantity": 1}],
            "status": "pending",
            "payment_status": "unpaid",
        },
    )
    assert third.status_code == 201
    order1_detail = await client.get(f"/api/v1/admin/orders/{first.json()['id']}")
    assert order1_detail.json()["customer"]["name"] == "Amira Ben Ali"
    assert order1_detail.json()["customer"]["email"] == "amira@example.test"

    # 3. Optimistic locking: stale version returns 409
    ok_patch = await client.patch(
        f"/api/v1/admin/orders/{first.json()['id']}",
        json={"status": "delivered", "version": first.json()["version"]},
    )
    assert ok_patch.status_code == 200
    stale_put = await client.put(
        f"/api/v1/admin/orders/{first.json()['id']}",
        json=payload | {"status": "delivered", "version": first.json()["version"]},
    )
    assert stale_put.status_code == 409

    # 4. Illegal transition: delivered -> cancelled returns 409 and does NOT restock
    illegal = await client.patch(
        f"/api/v1/admin/orders/{first.json()['id']}",
        json={"status": "cancelled", "version": ok_patch.json()["version"]},
    )
    assert illegal.status_code == 409
    await test_session.refresh(variant)
    assert variant.stock_quantity == 7


@pytest.mark.asyncio
async def test_contact_admin_and_persistent_media(client, tmp_path):
    # 1. Public contact -> admin list -> admin status update
    created_contact = await client.post(
        "/api/v1/contact",
        json={
            "name": "Yasmine",
            "contact_phone": "21698765432",
            "message": "Bonjour, faites-vous des plateaux pour 30 personnes ?",
        },
    )
    assert created_contact.status_code == 201
    contacts = await client.get("/api/v1/admin/contact-requests")
    assert contacts.status_code == 200
    assert len(contacts.json()) == 1
    contact_id = contacts.json()[0]["id"]

    patched = await client.patch(
        f"/api/v1/admin/contact-requests/{contact_id}",
        json={"status": "replied"},
    )
    assert patched.status_code == 200
    assert patched.json()["status"] == "replied"

    # 2. Persistent media: upload PNG, delete local file, GET /media/<file> still succeeds from DB
    png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    upload = await client.post(
        "/api/products/images",
        files=[("files", ("test.png", png_bytes, "image/png"))],
    )
    assert upload.status_code == 201
    image_url = upload.json()["images"][0]["image_url"]
    filename = image_url.rsplit("/", 1)[-1]

    from pathlib import Path
    local_file = Path(get_settings().media_root) / filename
    if local_file.exists():
        local_file.unlink()

    served = await client.get(image_url)
    assert served.status_code == 200
    assert served.content == png_bytes

@pytest.mark.asyncio
async def test_checkout_delivery_preview_preparation_and_tunis_midnight(client, test_session, monkeypatch):
    from datetime import UTC, datetime
    from app.api.v1.public import orders as public_orders
    from app.services import order as order_service

    class Clock(datetime):
        instant = datetime(2026, 12, 13, 22, 59, tzinfo=UTC)

        @classmethod
        def now(cls, tz=None):
            return cls.instant.astimezone(tz) if tz else cls.instant.replace(tzinfo=None)

    monkeypatch.setattr(public_orders, "datetime", Clock)
    monkeypatch.setattr(order_service, "datetime", Clock)
    product = Product(name="Plat préparé", slug="plat-prepare", preorder_delay_days=2, is_published=True)
    quick = Product(name="Plat rapide", slug="plat-rapide", preorder_delay_days=0, is_published=True)
    test_session.add_all([product, quick])
    await test_session.flush()
    variants = [
        ProductVariant(
            product_id=item.id, name="Portion", price=Decimal("10.000"),
            unit=UnitEnum.portion, is_available=True, track_stock=True, stock_quantity=5,
        )
        for item in (product, quick)
    ]
    zone = DeliveryZone(name="Tunis test", fee=Decimal("4.500"), is_active=True)
    inactive = DeliveryZone(name="Zone inactive", fee=Decimal("1.000"), is_active=False)
    test_session.add_all([*variants, zone, inactive])
    await test_session.commit()

    payload = {
        "customer_name": "Client Tunis",
        "customer_phone": "21621000000",
        "fulfillment_method": "delivery",
        "delivery_zone_id": zone.id,
        "delivery_address": "  12 rue de Tunis  ",
        "items": [{"variant_id": variant.public_id, "quantity": 1} for variant in variants],
    }
    endpoint = "/api/v1/orders"
    preview = await client.post(f"{endpoint}/preview", json=payload)
    assert preview.status_code == 200, preview.text
    assert preview.json()["earliest_date"] == "2026-12-15"

    Clock.instant = datetime(2026, 12, 13, 23, 0, tzinfo=UTC)
    preview = await client.post(f"{endpoint}/preview", json=payload)
    assert preview.json()["earliest_date"] == "2026-12-16"
    assert Decimal(preview.json()["delivery_fee"]) == Decimal("4.500")

    for invalid, message in (
        ({"delivery_address": "   "}, "adresse"),
        ({"delivery_zone_id": None}, "zone"),
        ({"delivery_zone_id": inactive.id}, "inactive"),
        ({"delivery_zone_id": 99999}, "introuvable"),
        ({"desired_date": "2026-12-13"}, "passée"),
        ({"desired_date": "2026-12-15"}, "16/12/2026"),
        ({"desired_date": "2026-12-15T00:30:00+02:00"}, "16/12/2026"),
    ):
        result = await client.post(endpoint, json=payload | invalid)
        assert result.status_code == 400, result.text
        assert message in result.json()["detail"]

    valid = payload | {
        "desired_date": "2026-12-16", "delivery_fee": "0.000",
        "idempotency_key": "tunis-midnight",
    }
    created = await client.post(endpoint, json=valid)
    assert created.status_code == 201, created.text
    assert Decimal(created.json()["total"]) == Decimal("24.500")
    record = await test_session.get(Order, created.json()["id"])
    assert record.delivery_address == "12 rue de Tunis"
    assert record.desired_date.replace(tzinfo=UTC) == datetime(2026, 12, 15, 23, 0, tzinfo=UTC)

    listing = await client.get("/api/v1/admin/orders")
    assert listing.status_code == 200
    assert created.json()["order_number"] in {row["order_number"] for row in listing.json()}

    Clock.instant = datetime(2026, 12, 20, 12, 0, tzinfo=UTC)
    replay = await client.post(endpoint, json=valid)
    assert replay.status_code == 201
    assert replay.json()["order_number"] == created.json()["order_number"]
    for variant in variants:
        await test_session.refresh(variant)
        assert variant.stock_quantity == 4

    pickup = await client.post(endpoint, json=payload | {
        "fulfillment_method": "pickup", "delivery_zone_id": None, "delivery_address": None,
    })
    assert pickup.status_code == 201, pickup.text
    assert Decimal(pickup.json()["delivery_fee"]) == 0
