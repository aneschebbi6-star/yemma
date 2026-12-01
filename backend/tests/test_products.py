import logging
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.api.v1.public import catalog
from app.core.deps import get_current_admin
from app.db.session import Base, get_db
from app.main import app
from app.models import (
    AdminUser,
    Customer,
    Order,
    OrderItem,
    Product,
    ProductImage,
    ProductVariant,
)
from app.schemas.admin import ProductImageAdminResponse
from app.schemas.catalog import ProductListItem

TEST_DATABASE_URL = "sqlite+aiosqlite:///:memory:"


@pytest_asyncio.fixture
async def product_client():
    engine = create_async_engine(TEST_DATABASE_URL)
    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

    async with session_factory() as session:
        async def override_get_db():
            yield session

        async def override_admin():
            return AdminUser(id=1, email="admin@example.test", password_hash="unused")

        app.dependency_overrides[get_db] = override_get_db
        app.dependency_overrides[get_current_admin] = override_admin
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            yield client, session

    app.dependency_overrides.clear()
    await engine.dispose()


def product_payload() -> dict:
    return {
        "name": "Pastilla maison",
        "description": "Feuilletage et garniture maison.",
        "category": "snacks",
        "taste": "Poulet amande",
        "is_active": True,
        "discount_percent": "10",
        "variants": [
            {
                "name": "Une personne",
                "price": "12.000",
                "unit": "personne",
                "is_default": True,
                "track_stock": True,
                "stock_quantity": 5,
            },
            {
                "name": "Deux personnes",
                "price": "20.000",
                "unit": "personne",
                "sort_order": 1,
            },
        ],
        "images": [
            {
                "image_url": "https://images.example.test/pastilla-main.jpg",
                "is_main": True,
            },
            {"image_url": "https://images.example.test/pastilla-detail.jpg"},
        ],
    }


@pytest.mark.asyncio
async def test_product_crud_and_collection_replacement(product_client):
    client, session = product_client
    response = await client.post("/api/products", json=product_payload())
    assert response.status_code == 201
    created = response.json()
    assert created["category"] == "snacks"
    assert Decimal(created["discount_percent"]) == Decimal("10")
    assert len(created["variants"]) == 2
    assert len(created["images"]) == 2
    assert created["images"][0]["is_main"] is True

    listing = await client.get("/api/products")
    assert listing.status_code == 200
    assert len(listing.json()) == 1

    detail = await client.get(f"/api/products/{created['id']}")
    assert detail.status_code == 200
    revised = product_payload()
    revised["is_active"] = False
    revised["variants"] = [created["variants"][1] | {"is_default": True}]
    revised["images"] = [created["images"][1] | {"is_main": True, "sort_order": 0}]

    update = await client.put(f"/api/products/{created['id']}", json=revised)
    assert update.status_code == 200
    updated = update.json()
    assert updated["is_active"] is False
    assert len(updated["variants"]) == 1
    assert updated["variants"][0]["is_default"] is True
    assert len(updated["images"]) == 1
    assert updated["images"][0]["is_main"] is True

    deleted = await client.delete(f"/api/products/{created['id']}")
    assert deleted.status_code == 204
    assert (await client.get(f"/api/products/{created['id']}")).status_code == 404
    assert await session.scalar(
        select(ProductVariant.id).where(ProductVariant.product_id == created["id"])
    ) is None
    assert await session.scalar(
        select(ProductImage.id).where(ProductImage.product_id == created["id"])
    ) is None


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("category", "meals"),
        ("discount_percent", "100.01"),
        ("variants", []),
    ],
)
async def test_product_validation_rejects_invalid_fields(product_client, field, value):
    client, _ = product_client
    payload = product_payload()
    payload[field] = value
    response = await client.post("/api/products", json=payload)
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_product_requires_nonblank_text_and_one_main_image(product_client):
    client, _ = product_client
    payload = product_payload()
    payload["taste"] = "   "
    assert (await client.post("/api/products", json=payload)).status_code == 422

    payload = product_payload()
    payload["images"] = []
    assert (await client.post("/api/products", json=payload)).status_code == 422

    payload = product_payload()
    payload["images"][1]["is_main"] = True
    assert (await client.post("/api/products", json=payload)).status_code == 422


@pytest.mark.asyncio
async def test_variant_price_unit_and_default_are_validated(product_client):
    client, _ = product_client
    payload = product_payload()
    payload["variants"][0]["price"] = "-1"
    assert (await client.post("/api/products", json=payload)).status_code == 422

    payload = product_payload()
    payload["variants"][0]["unit"] = "tray"
    assert (await client.post("/api/products", json=payload)).status_code == 422

    payload = product_payload()
    payload["variants"][0]["is_default"] = False
    assert (await client.post("/api/products", json=payload)).status_code == 422


@pytest.mark.asyncio
async def test_zero_price_and_full_discount_are_valid(product_client):
    client, _ = product_client
    payload = product_payload()
    payload["discount_percent"] = "100"
    payload["variants"] = [payload["variants"][0] | {"price": "0.000"}]
    response = await client.post("/api/products", json=payload)
    assert response.status_code == 201
    assert Decimal(response.json()["variants"][0]["discounted_price"]) == Decimal("0.000")


@pytest.mark.asyncio
async def test_public_catalog_excludes_inactive_products_and_returns_display_fields(product_client):
    client, _ = product_client
    active = (await client.post("/api/products", json=product_payload())).json()
    inactive_payload = product_payload()
    inactive_payload["is_active"] = False
    await client.post("/api/products", json=inactive_payload)

    admin_list = await client.get("/api/products")
    assert admin_list.status_code == 200
    assert len(admin_list.json()) == 2

    response = await client.get("/api/v1/catalog/products")
    assert response.status_code == 200
    products = response.json()
    assert [product["id"] for product in products] == [active["id"]]
    assert Decimal(products[0]["discount_percent"]) == Decimal("10")
    default_variant = next(variant for variant in products[0]["variants"] if variant["is_default"])
    assert Decimal(default_variant["discounted_price"]) == Decimal("10.800")
    assert products[0]["images"][0]["is_main"] is True


@pytest.mark.asyncio
async def test_public_catalog_respects_product_limit(product_client):
    client, _ = product_client
    for index in range(5):
        payload = product_payload()
        payload["name"] = f"Pastilla maison {index}"
        await client.post("/api/products", json=payload)

    response = await client.get("/api/v1/catalog/products?limit=3")

    assert response.status_code == 200
    assert len(response.json()) == 3


def test_catalog_response_accepts_null_product_image_url():
    response = ProductListItem.model_validate(
        {
            "id": 1,
            "public_id": "product-public-id",
            "name": "Produit sans image",
            "slug": "produit-sans-image",
            "is_available": True,
            "images": [{"id": 1, "image_url": None}],
            "variants": [],
        }
    )

    assert response.images[0].image_url is None
    admin_image = ProductImageAdminResponse.model_validate(
        {
            "id": 1,
            "image_url": None,
            "alt_text": None,
            "sort_order": 0,
            "is_main": True,
        }
    )
    assert admin_image.image_url is None


@pytest.mark.asyncio
async def test_public_catalog_logs_unexpected_exception_and_reraises(monkeypatch, caplog):
    async def fail_listing(*_args):
        raise RuntimeError("database unavailable")

    monkeypatch.setattr(catalog, "_list_products", fail_listing)

    with caplog.at_level(logging.ERROR, logger=catalog.__name__):
        with pytest.raises(RuntimeError, match="database unavailable"):
            await catalog.list_products(category=None, limit=None, db=None)

    assert "Erreur inattendue lors du chargement du catalogue public" in caplog.text
    assert "Traceback (most recent call last)" in caplog.text


@pytest.mark.asyncio
async def test_public_catalog_logs_response_validation_error(monkeypatch, caplog):
    async def return_invalid_product(*_args):
        return [{}]

    monkeypatch.setattr(catalog, "_list_products", return_invalid_product)

    with caplog.at_level(logging.ERROR, logger=catalog.__name__):
        with pytest.raises(ValueError):
            await catalog.list_products(category=None, limit=None, db=None)

    assert "Erreur inattendue lors du chargement du catalogue public" in caplog.text
    assert "ValidationError" in caplog.text


@pytest.mark.asyncio
async def test_product_with_order_history_cannot_be_deleted(product_client):
    client, session = product_client
    created = (await client.post("/api/products", json=product_payload())).json()
    product = await session.get(Product, created["id"])
    customer = Customer(name="Client", phone="21600000000")
    session.add(customer)
    await session.flush()
    order = Order(
        order_number="YM-20261130-TEST",
        customer_id=customer.id,
        subtotal=Decimal("10.000"),
        delivery_fee=Decimal("0.000"),
        total=Decimal("10.000"),
    )
    session.add(order)
    await session.flush()
    session.add(
        OrderItem(
            order_id=order.id,
            product_id=product.id,
            product_name=product.name,
            variant_name="Une personne",
            unit="personne",
            quantity=1,
            unit_price=Decimal("10.000"),
            line_total=Decimal("10.000"),
        )
    )
    await session.commit()

    response = await client.delete(f"/api/products/{product.id}")
    assert response.status_code == 409
    assert "commandes" in response.json()["detail"]
    assert await session.scalar(select(Product.id).where(Product.id == product.id)) == product.id


@pytest.mark.asyncio
async def test_product_routes_require_admin_authentication(product_client):
    client, _ = product_client
    admin_override = app.dependency_overrides.pop(get_current_admin)
    try:
        response = await client.get("/api/products")
        upload_response = await client.post(
            "/api/products/images",
            files=[("files", ("dish.png", b"\x89PNG\r\n\x1a\nimage", "image/png"))],
        )
    finally:
        app.dependency_overrides[get_current_admin] = admin_override
    assert response.status_code == 401
    assert upload_response.status_code == 401


@pytest.mark.asyncio
async def test_product_image_upload_saves_multiple_supported_images(product_client, tmp_path, monkeypatch):
    client, _ = product_client
    monkeypatch.setattr(
        "app.api.products.get_settings",
        lambda: SimpleNamespace(media_root=str(tmp_path)),
    )
    png_content = b"\x89PNG\r\n\x1a\nimage-data"
    webp_content = b"RIFFxxxxWEBPimage-data"

    response = await client.post(
        "/api/products/images",
        files=[
            ("files", ("dish.png", png_content, "image/png")),
            ("files", ("dish.webp", webp_content, "image/webp")),
        ],
    )

    assert response.status_code == 201
    image_urls = [image["image_url"] for image in response.json()["images"]]
    assert [Path(tmp_path, image_url.removeprefix("/media/")).read_bytes() for image_url in image_urls] == [
        png_content,
        webp_content,
    ]


@pytest.mark.asyncio
async def test_product_image_upload_rejects_non_image_files(product_client, tmp_path, monkeypatch):
    client, _ = product_client
    monkeypatch.setattr(
        "app.api.products.get_settings",
        lambda: SimpleNamespace(media_root=str(tmp_path)),
    )

    response = await client.post(
        "/api/products/images",
        files=[("files", ("not-an-image.txt", b"not an image", "text/plain"))],
    )

    assert response.status_code == 415
    assert response.json()["detail"].startswith("Format non pris en charge")
    assert list(Path(tmp_path).iterdir()) == []


@pytest.mark.asyncio
async def test_discount_and_tracked_stock_apply_to_orders(product_client):
    client, session = product_client
    payload = product_payload()
    payload["discount_percent"] = "10"
    payload["variants"] = [payload["variants"][0] | {"price": "10.000", "stock_quantity": 3}]
    payload["images"] = [payload["images"][0]]
    created = (await client.post("/api/products", json=payload)).json()
    variant = created["variants"][0]

    order = await client.post(
        "/api/v1/orders",
        json={"customer_name": "Client", "customer_phone": "21600000000", "items": [
            {"variant_id": variant["public_id"], "quantity": 2}
        ]},
    )
    assert order.status_code == 201
    assert Decimal(order.json()["subtotal"]) == Decimal("18.000")
    remaining = await session.get(ProductVariant, variant["id"])
    await session.refresh(remaining)
    assert remaining.stock_quantity == 1

    insufficient = await client.post(
        "/api/v1/orders",
        json={"customer_name": "Client", "customer_phone": "21600000000", "items": [
            {"variant_id": variant["public_id"], "quantity": 4}
        ]},
    )
    assert insufficient.status_code == 400
    assert "stock" in insufficient.json()["detail"].lower()
