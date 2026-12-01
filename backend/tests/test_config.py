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
