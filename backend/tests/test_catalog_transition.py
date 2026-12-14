import asyncio
import json
import os
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path
from uuid import UUID, uuid4

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from httpx import ASGITransport, AsyncClient
from sqlalchemy import MetaData, Table, create_engine, func, select, text, update
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.security import hash_password
from app.db.session import Base, get_db
from app.main import app
from app.models import Order, OrderItem, ProductVariant

BACKEND = Path(__file__).resolve().parents[1]
CATALOG = json.loads((BACKEND / "alembic/versions/catalog_0004.json").read_text(encoding="utf-8"))


def add_existing_data(connection):
    metadata = MetaData()
    products, variants, images, customers, orders, items, admins = (
        Table(name, metadata, autoload_with=connection)
        for name in ("products", "product_variants", "product_images", "customers", "orders", "order_items", "admin_users")
    )
    now = datetime.now(UTC)
    product_metadata = {"image_to_confirm": False} if "image_to_confirm" in products.c else {}
    product_id = connection.execute(products.insert().values(
        public_id=str(uuid4()), slug="harcha-beurre-miel", name="Harcha beurre & miel",
        is_published=True, is_available=True, sort_order=2, created_at=now, updated_at=now,
        discount_percent=0, **product_metadata,
    )).inserted_primary_key[0]
    variant_public_id = str(uuid4())
    variant_metadata = {"price_to_confirm": False} if "price_to_confirm" in variants.c else {}
    variant_id = connection.execute(variants.insert().values(
        product_id=product_id, public_id=variant_public_id, name="Pièce",
        price=Decimal("1.500"), unit="piece", is_available=True, is_default=True,
        stock_quantity=0, track_stock=False, sort_order=0, **variant_metadata,
    )).inserted_primary_key[0]
    customer_id = connection.execute(customers.insert().values(
        public_id=str(uuid4()), name="Client test", phone="21620000000", created_at=now,
    )).inserted_primary_key[0]
    order_id = connection.execute(orders.insert().values(
        order_number="YM-OLD", customer_id=customer_id, subtotal=2, delivery_fee=0, total=2,
        status="delivered", payment_status="unpaid", created_at=now, updated_at=now,
    )).inserted_primary_key[0]
    connection.execute(items.insert().values(
        order_id=order_id, product_id=product_id, variant_id=variant_id,
        product_name="Ancienne Harcha", variant_name="Pièce", unit="piece", quantity=1,
        unit_price=2, line_total=2,
    ))
    connection.execute(admins.insert().values(
        email="catalogue@example.test", password_hash=hash_password("Mot-de-passe-test-123"),
        full_name="Admin test", is_active=True, created_at=now, updated_at=now,
    ))
    for demo in CATALOG["legacy_demo_products"]:
        fields = {name: demo[name] for name in ("slug", "name", "description", "category_type", "taste", "ingredients", "allergens")}
        demo_id = connection.execute(products.insert().values(
            **fields, **product_metadata, public_id=str(uuid4()), is_published=True,
            is_available=True, discount_percent=0, sort_order=0, created_at=now, updated_at=now,
        )).inserted_primary_key[0]
        connection.execute(images.insert().values(
            product_id=demo_id, image_url=demo["image"], sort_order=0, is_main=True,
        ))
        for index, variant in enumerate(demo["variants"]):
            connection.execute(variants.insert().values(
                **(variant | {"price": Decimal(variant["price"])}), **variant_metadata,
                product_id=demo_id, public_id=str(uuid4()), is_available=True,
                is_default=index == 0, sort_order=0, stock_quantity=0, track_stock=False,
            ))
    return variant_id, variant_public_id


@pytest.fixture(params=["sqlite", "postgresql"])
def migrated_catalog(request, tmp_path):
    media_name = f"catalog-test-{uuid4().hex}.webp"
    config = Config(str(BACKEND / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND / "alembic"))
    importer = ScriptDirectory.from_config(config).get_revision("0004_public_catalog").module
    schema = None
    connect_args = {}
    if request.param == "postgresql":
        url = os.environ.get("YEMMA_TEST_POSTGRES_URL")
        if not url:
            pytest.skip("YEMMA_TEST_POSTGRES_URL requis pour les tests PostgreSQL")
        url = make_url(url)
        sync_engine = create_engine(url.set(drivername="postgresql+psycopg"))
        async_url = url.set(drivername="postgresql+asyncpg")
        schema = f"test_catalog_{uuid4().hex}"
        connect_args = {"server_settings": {"search_path": schema}}
        with sync_engine.begin() as connection:
            connection.exec_driver_sql(f'CREATE SCHEMA "{schema}"')
    else:
        database = tmp_path / "catalog.db"
        sync_engine = create_engine(f"sqlite:///{database}")
        async_url = f"sqlite+aiosqlite:///{database}"

    try:
        with sync_engine.begin() as connection:
            if schema:
                connection.exec_driver_sql(f'SET LOCAL search_path TO "{schema}"')
                config.attributes["connection"] = connection
                command.upgrade(config, "0003_order_variant_reference")
            else:
                Base.metadata.create_all(connection)

            existing = add_existing_data(connection)
            if schema:
                command.upgrade(config, "0005_audit_fixes")
            else:
                importer.import_catalog(connection)

            media = Table("media_files", MetaData(), autoload_with=connection)
            connection.execute(media.insert().values(
                filename=media_name,
                content_type="image/webp",
                data=b"yemma-media",
                created_at=datetime.now(UTC),
            ))
            if schema:
                command.upgrade(config, "head")
            importer.import_catalog(connection)
            products = Table("products", MetaData(), autoload_with=connection)
            variants = Table("product_variants", MetaData(), autoload_with=connection)
            assert connection.scalar(select(func.count()).select_from(products)) == 12
            assert connection.scalar(select(func.count()).select_from(variants)) == 31

        yield async_url, connect_args, existing, media_name
    finally:
        if schema:
            with sync_engine.begin() as connection:
                connection.exec_driver_sql(f'DROP SCHEMA "{schema}" CASCADE')
        sync_engine.dispose()


@pytest.mark.asyncio
async def test_catalog_migration_to_orders_and_admin(migrated_catalog, monkeypatch, tmp_path):
    from app.main import settings
    monkeypatch.setattr(settings, "media_root", str(tmp_path / "media"))
    url, connect_args, existing, media_name = migrated_catalog
    engine = create_async_engine(url, connect_args=connect_args)
    sessions = async_sessionmaker(engine, expire_on_commit=False)

    async def override_db():
        async with sessions() as session:
            yield session

    app.dependency_overrides[get_db] = override_db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test", headers={"Origin": "http://localhost:3000"}) as client:
            login = await client.post("/api/v1/admin/auth/login", json={
                "email": "catalogue@example.test", "password": "Mot-de-passe-test-123",
            })
            assert login.status_code == 200, login.text
            client.headers["X-Yemma-CSRF"] = client.cookies["yemma_admin_csrf"]

            listing = (await client.get("/api/v1/catalog/products")).json()
            assert len(listing) == 9
            categories = (await client.get("/api/v1/catalog/categories")).json()
            assert [category["slug"] for category in categories] == ["snacks", "plats", "salades"]
            by_slug = {product["slug"]: product for product in listing}
            variants = []
            for source in CATALOG["products"]:
                slug = source["slug"]
                product = (await client.get(f"/api/v1/catalog/products/{slug}")).json()
                assert product["id"] == by_slug[slug]["id"]
                for field in ("name", "description", "ingredients", "allergens", "images"):
                    if field == "images":
                        assert product[field][0]["image_url"] == source[field][0]["image_url"]
                    else:
                        assert product[field] == source[field]
                assert product["fillings"] == source.get("fillings", [])
                assert len(product["variants"]) == len(source["variants"])
                for value, original in zip(product["variants"], source["variants"], strict=True):
                    assert value["legacy_cart_id"] == original["legacy_cart_id"]
                    assert str(UUID(value["public_id"])) == value["public_id"]
                    assert value["name"] == original["name"]
                    assert value["filling"] == original.get("filling")
                    assert value["price_to_confirm"] is original["price_to_confirm"]
                    if value["id"] == existing[0]:
                        assert value["public_id"] == existing[1]
                        assert Decimal(value["price"]) == Decimal("1.500")
                    else:
                        assert Decimal(value["price"]) == Decimal(original["price"])
                    variants.append(value)
            assert len({value["public_id"] for value in variants}) == 23

            order = await client.post("/api/v1/orders", json={
                "customer_name": "Acheteur test", "customer_phone": "21621000000",
                "items": [{"variant_id": value["public_id"], "quantity": 1} for value in variants],
            })
            assert order.status_code == 201, order.text
            created = order.json()
            admin_orders = (await client.get("/api/v1/admin/orders")).json()
            assert any(value["order_number"] == created["order_number"] for value in admin_orders)
            assert created["items"][0]["variant_name"] == "Nature · 10 cm"
            async with sessions() as session:
                rows = (await session.scalars(select(OrderItem).where(OrderItem.order_id == created["id"]))).all()
                assert {row.variant_id for row in rows} == {value["id"] for value in variants}
                old = await session.scalar(select(OrderItem).where(OrderItem.order_id != created["id"]))
                assert (old.variant_id, old.product_name, old.unit_price) == (existing[0], "Ancienne Harcha", Decimal("2"))

            # A historical order can still be managed when its variant link is missing.
            old_order = next(value for value in admin_orders if value["order_number"] == "YM-OLD")
            async with sessions.begin() as session:
                await session.execute(
                    update(OrderItem).where(OrderItem.order_id == old_order["id"]).values(variant_id=None)
                )
            legacy = (await client.get(f"/api/v1/admin/orders/{old_order['id']}")).json()
            saved = await client.put(f"/api/v1/admin/orders/{legacy['id']}", json={
                "customer_name": legacy["customer"]["name"],
                "customer_phone": legacy["customer"]["phone"],
                "status": legacy["status"],
                "payment_status": legacy["payment_status"],
                "version": legacy["version"],
                "internal_notes": "Note sur une commande historique",
            })
            assert saved.status_code == 200, saved.text
            assert saved.json()["items"] == legacy["items"]
            assert saved.json()["items"][0]["variant_id"] is None
            assert saved.json()["total"] == legacy["total"]
            # Restore the relationship for the existing deletion-protection scenario below.
            async with sessions.begin() as session:
                await session.execute(
                    update(OrderItem).where(OrderItem.order_id == old_order["id"]).values(variant_id=existing[0])
                )

            product_id = by_slug["harcha-beurre-miel"]["id"]
            endpoint = f"/api/products/{product_id}"
            admin_product = (await client.get(endpoint)).json()
            admin_product["variants"][0].update(price="2.700", stock_quantity=0, track_stock=True)
            product_update = await client.put(endpoint, json=admin_product)
            assert product_update.status_code == 200, product_update.text
            public_product = (await client.get("/api/v1/catalog/products/harcha-beurre-miel")).json()
            variant = public_product["variants"][0]
            assert (variant["price"], variant["in_stock"], variant["public_id"]) == ("2.700", False, existing[1])
            assert (await client.post("/api/v1/orders", json={
                "customer_name": "Acheteur test", "customer_phone": "21621000000",
                "items": [{"variant_id": existing[1], "quantity": 1}],
            })).status_code == 400
            await check_order_replays(client, sessions, existing, bool(connect_args))

            admin_product["is_available"] = False
            assert (await client.put(endpoint, json=admin_product)).status_code == 200
            public_product = (await client.get("/api/v1/catalog/products/harcha-beurre-miel")).json()
            assert public_product["is_available"] is False

            admin_product["variants"] = [admin_product["variants"][1] | {"is_default": True}]
            assert (await client.put(endpoint, json=admin_product)).status_code == 409

            new_product = await client.post("/api/products", json={
                "name": "Salade nouvelle", "description": "Nouvelle spécialité", "taste": "Épicé",
                "category": "salades", "is_active": True,
                "variants": [{"name": "Portion", "unit": "piece", "price": "4.100", "is_default": True}],
                "images": [{"image_url": f"/media/{media_name}", "is_main": True}],
            })
            assert new_product.status_code == 201, new_product.text
            salad = (await client.get("/api/v1/catalog/products?category=salades")).json()
            displayed = next(value for value in salad if value["id"] == new_product.json()["id"])
            detail = (await client.get(f"/api/v1/catalog/products/{displayed['slug']}")).json()
            assert detail["images"][0]["image_url"] == f"/media/{media_name}"
            saved_media = await client.get(detail["images"][0]["image_url"])
            assert saved_media.status_code == 200
            assert saved_media.content == b"yemma-media"

            await check_geo_delivery(client, variants[-1]["public_id"])
            # The history only needs columns already present before migration 0006.
            async with sessions.begin() as session:
                await session.execute(text("ALTER TABLE orders DROP COLUMN idempotency_fingerprint"))
            history = await client.get("/api/v1/admin/orders")
            assert history.status_code == 200, history.text
            assert any(order["order_number"] == "YM-OLD" for order in history.json())
            old_detail = await client.get(f"/api/v1/admin/orders/{old_order['id']}")
            assert old_detail.status_code == 200, old_detail.text
            assert old_detail.json()["items"][0]["unit_price"] == 2
    finally:
        app.dependency_overrides.pop(get_db, None)
        await engine.dispose()

async def check_order_replays(client, sessions, existing, concurrent):
    variant_id, public_id = existing
    public_path = "/api/v1/orders"
    admin_path = "/api/v1/admin/orders"
    for path in (public_path, admin_path):
        async with sessions.begin() as session:
            await session.execute(
                update(ProductVariant).where(ProductVariant.id == variant_id).values(stock_quantity=1)
            )

        key = str(uuid4())
        payload = {
            "idempotency_key": key,
            "customer_name": "Acheteur test",
            "customer_phone": "21621000000",
            "items": [{"variant_id": public_id, "quantity": 1}],
        }

        async def submit(body=payload, endpoint=path):
            return await client.post(endpoint, json=body)

        if concurrent:
            first, second = await asyncio.gather(submit(), submit())
        else:
            first, second = await submit(), await submit()
        assert first.status_code == second.status_code == 201, (first.text, second.text)
        assert first.json()["order_number"] == second.json()["order_number"]
        different = await submit(payload | {"notes": "Changed"})
        assert different.status_code == 409
        other_channel = await submit(endpoint=admin_path if path == public_path else public_path)
        assert other_channel.status_code == 409

        async with sessions() as session:
            assert await session.scalar(select(func.count()).select_from(Order).where(Order.idempotency_key == key)) == 1
            assert (await session.get(ProductVariant, variant_id)).stock_quantity == 0

        if path == admin_path:
            order_id = first.json()["id"]
            deletion = await client.delete(f"{admin_path}/{order_id}")
            assert deletion.status_code == 204
            assert (await submit()).status_code == 410
            async with sessions() as session:
                assert (await session.get(ProductVariant, variant_id)).stock_quantity == 1



async def check_geo_delivery(client, variant_id):
    admin = "/api/v1/admin/delivery/settings"
    config = (await client.get(admin)).json()
    assert (await client.put(admin, json=config)).status_code == 200
    point = config["origin"]
    path = "/api/v1/orders"
    body = {"items": [{"variant_id": variant_id, "quantity": 1}],
            "fulfillment_method": "delivery", "point": point}
    preview = (await client.post(path + "/preview", json=body)).json()
    assert Decimal(preview["delivery_fee"]) == 5
    pickup = (await client.post(path + "/preview", json={
        "items": body["items"], "fulfillment_method": "pickup",
    })).json()
    assert Decimal(pickup["delivery_fee"]) == 0
    body.update(customer_name="Test livraison", customer_phone="21621111111",
                delivery_address="Mnihla", expected_total=preview["total"],
                expected_fee=preview["delivery_fee"], idempotency_key=str(uuid4()))
    assert (await client.post(path, json=body | {"delivery_fee": 0})).status_code == 422
    assert (await client.post(path, json=body | {"expected_fee": "0"})).status_code == 400
    assert (await client.post(path, json=body | {"delivery_address": " "})).status_code == 400
    assert (await client.post(path, json=body | {"point": {"latitude": 0, "longitude": 0}})).status_code == 400
    placed = await client.post(path, json=body)
    assert placed.status_code == 201, placed.text
    assert (await client.put(admin, json=config | {"minimum": "6"})).status_code == 200
    repeated = await client.post(path, json=body)
    assert repeated.json()["order_number"] == placed.json()["order_number"]
    assert (await client.post(path, json=body | {"idempotency_key": str(uuid4())})).status_code == 400
    history = (await client.get("/api/v1/admin/orders")).json()
    saved = next(o for o in history if o["id"] == placed.json()["id"])
    assert saved["delivery_fee"] == 5
    assert float(saved["delivery_latitude"]) == point["latitude"]
