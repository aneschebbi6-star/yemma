from datetime import UTC, datetime, timedelta

import pytest
import pytest_asyncio
from fastapi.routing import APIRoute
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.config import get_settings
from app.core.deps import CSRF_COOKIE, SESSION_COOKIE, get_current_admin
from app.core.security import hash_password
from app.db.session import Base, get_db
from app.main import app
from app.models import AdminUser
from app.models.models import AdminSession

ORIGIN = "http://localhost:3000"
AUTH = "/api/v1/admin/auth"
ME = AUTH + "/me"
ADMIN = {"email": "auth-test@example.test", "password": "SamplePassword!23"}


@pytest_asyncio.fixture
async def secure_client():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    async with sessions.begin() as session:
        session.add(AdminUser(email=ADMIN["email"], password_hash=hash_password(ADMIN["password"]), is_active=True))

    async def override():
        async with sessions() as session:
            yield session

    app.dependency_overrides[get_db] = override
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="https://api.test", headers={"Origin": ORIGIN},
        ) as client:
            yield client, sessions
    finally:
        app.dependency_overrides.pop(get_db, None)
        await engine.dispose()


@pytest.mark.asyncio
async def test_cookie_csrf_logout_and_expiry(secure_client):
    client, sessions = secure_client
    assert (await client.get(ME)).status_code == 401
    assert (await client.get("/api/products", headers={"Authorization": "Bearer old-token"})).status_code == 401
    assert (await client.post(AUTH + "/login", json=ADMIN, headers={"Origin": "https://foreign.test"})).status_code == 403
    login = await client.post(AUTH + "/login", json=ADMIN)
    assert login.status_code == 200, login.text
    assert login.json() == {"authenticated": True}
    cookie_header = next(value for value in login.headers.get_list("set-cookie") if value.startswith(SESSION_COOKIE))
    assert "HttpOnly" in cookie_header and "SameSite=lax" in cookie_header
    original = client.cookies[SESSION_COOKIE]
    csrf = client.cookies[CSRF_COOKIE]
    me = await client.get(ME)
    assert me.status_code == 200
    assert me.headers["cache-control"] == "no-store"
    assert (await client.post("/api/products", json={}, headers={"X-Yemma-CSRF": "wrong"})).status_code == 403
    assert (await client.post(AUTH + "/logout")).status_code == 403
    assert (await client.post(
        AUTH + "/logout", headers={"X-Yemma-CSRF": csrf, "Origin": "https://foreign.test"},
    )).status_code == 403
    async with sessions() as session:
        stored = await session.scalar(select(AdminSession))
        assert stored.digest != original

    assert (await client.post(AUTH + "/logout", headers={"X-Yemma-CSRF": csrf})).status_code == 204
    assert (await client.get(ME, headers={"Cookie": f"{SESSION_COOKIE}={original}"})).status_code == 401
    replay = await client.post(AUTH + "/logout", headers={
        "Cookie": f"{SESSION_COOKIE}={original}", "X-Yemma-CSRF": csrf,
    })
    assert replay.status_code == 204
    assert any("Max-Age=0" in cookie for cookie in replay.headers.get_list("set-cookie"))
    assert (await client.post(AUTH + "/logout")).status_code == 204


    await client.post(AUTH + "/login", json=ADMIN)
    async with sessions.begin() as session:
        await session.execute(update(AdminSession).values(expires_at=datetime.now(UTC) - timedelta(seconds=1)))
    assert (await client.get(ME)).status_code == 401


@pytest.mark.asyncio
async def test_login_account_quota_cors_and_password_redaction(secure_client):
    client, _ = secure_client
    preflight = {"Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type"}
    assert (await client.options(AUTH + "/login", headers=preflight)).headers.get("access-control-allow-origin") == ORIGIN
    assert "access-control-allow-origin" not in (await client.options(
        AUTH + "/login", headers=preflight | {"Origin": "https://foreign.test"},
    )).headers
    invalid = await client.post(AUTH + "/login", json=ADMIN | {"password": "secret-input" * 20})
    assert invalid.status_code == 422 and "secret-input" not in invalid.text
    for _ in range(12):
        assert (await client.post(AUTH + "/login", json=ADMIN | {"password": "wrong"})).status_code == 401
    limited = await client.post(AUTH + "/login", json=ADMIN)
    assert limited.status_code == 429 and int(limited.headers["retry-after"]) > 0


@pytest.mark.asyncio
async def test_sensitive_public_routes_have_separate_limits(secure_client):
    client, _ = secure_client
    methods = [
        ("POST", "/api/v1/contact", 5),
        ("POST", "/api/v1/quote-requests", 5),
        ("POST", "/api/v1/orders", 15),
        ("GET", "/api/v1/orders/YM-UNKNOWN?phone=00000000", 20),
    ]
    for method, path, count in methods:
        for _ in range(count):
            response = await client.request(method, path)
            assert response.status_code == (404 if method == "GET" else 422)
        limited = await client.request(method, path, headers={"X-Forwarded-For": "203.0.113.22"})
        assert limited.status_code == 429
        assert "Retry-After" in limited.headers


@pytest.mark.asyncio
async def test_production_cookie_and_session_rotation(secure_client, monkeypatch):
    client, _ = secure_client
    settings = get_settings()
    monkeypatch.setattr(settings, "allowed_origins", "https://admin.test")
    monkeypatch.setattr(settings, "environment", "production")
    client.headers["Origin"] = "https://admin.test"
    issued = await client.post(AUTH + "/login", json=ADMIN)
    assert issued.status_code == 200, issued.text
    assert all("Secure" in cookie for cookie in issued.headers.get_list("set-cookie"))
    before = client.cookies[SESSION_COOKIE]
    assert (await client.post(AUTH + "/login", json=ADMIN)).status_code == 200
    assert before != client.cookies[SESSION_COOKIE]
    assert (await client.get(ME, headers={"Cookie": f"{SESSION_COOKIE}={before}"})).status_code == 401


def test_all_administration_api_routes_use_server_authentication():
    for route in app.routes:
        if not isinstance(route, APIRoute) or route.path in {AUTH + "/login", AUTH + "/logout"}:
            continue
        if route.path.startswith(("/api/v1/admin", "/api/products")):
            assert any(dep.call is get_current_admin for dep in route.dependant.dependencies), route.path

@pytest.mark.asyncio
async def test_successful_logins_do_not_consume_account_failure_quota(secure_client, monkeypatch):
    from app.api.v1.admin import routes
    monkeypatch.setattr(routes, "verify_password", lambda password, _: password == ADMIN["password"])
    client, _ = secure_client
    for _ in range(12):
        assert (await client.post(AUTH + "/login", json=ADMIN)).status_code == 200
    assert (await client.post(AUTH + "/login", json=ADMIN)).status_code == 200
