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
