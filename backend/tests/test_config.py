import pytest
from pydantic import ValidationError

from app.core.config import Settings


def test_neon_urls_use_psycopg_and_migrations_use_direct_url() -> None:
    settings = Settings(
        _env_file=None,
        database_url="postgresql://user@ep-test-pooler.example/db?sslmode=require&channel_binding=require",
        database_url_unpooled="postgresql://user@ep-test.example/db?sslmode=require&channel_binding=require",
        database_url_sync="postgresql+psycopg2://user@localhost/db",
    )

    assert settings.database_url.startswith("postgresql+asyncpg://")
    assert "ssl=require" in settings.database_url
    assert "channel_binding" not in settings.database_url
    assert settings.database_url_for_migrations.startswith(
        "postgresql+asyncpg://user@ep-test.example/"
    )
    assert "-pooler" not in settings.database_url_for_migrations
    assert settings.database_url_sync_for_migrations == settings.database_url_for_migrations
    assert settings.database_url_sync.startswith("postgresql+psycopg://")


def test_production_refuses_default_or_weak_secrets() -> None:
    with pytest.raises(ValidationError):
        Settings(_env_file=None, environment="production")

    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            environment="production",
            secret_key="a" * 32,
            admin_password="changez_ce_mot_de_passe",
        )

    valid = Settings(
        _env_file=None,
        environment="production",
        secret_key="prod-secret-key-with-at-least-32-chars",
        admin_password="StrongAdminPassword!2026",
    )
    assert valid.is_production is True


def test_cors_rejects_wildcard_origin() -> None:
    settings = Settings(_env_file=None, allowed_origins="http://localhost:3000,*")
    with pytest.raises(ValueError, match="ALLOWED_ORIGINS"):
        _ = settings.allowed_origins_list
