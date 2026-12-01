from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[3]


def _with_driver(url: str | None, driver: str) -> str | None:
    if url is None:
        return None
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql://", 1)
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", f"postgresql+{driver}://", 1)
    if driver == "asyncpg" and url.startswith("postgresql+psycopg://"):
        url = url.replace("postgresql+psycopg://", "postgresql+asyncpg://", 1)
    if driver == "psycopg" and url.startswith("postgresql+psycopg2://"):
        url = url.replace("postgresql+psycopg2://", "postgresql+psycopg://", 1)
    if driver == "asyncpg":
        parts = urlsplit(url)
        query = dict(parse_qsl(parts.query, keep_blank_values=True))
        query.pop("channel_binding", None)
        sslmode = query.pop("sslmode", None)
        if sslmode is not None:
            query.setdefault("ssl", sslmode)
        url = urlunsplit(parts._replace(query=urlencode(query)))
    return url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", PROJECT_ROOT / ".env.local"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Base de données
    database_url: str = "postgresql+asyncpg://yemma:yemma_dev_password@localhost:5432/yemma"
    database_url_sync: str = "postgresql+psycopg2://yemma:yemma_dev_password@localhost:5432/yemma"
    database_url_unpooled: str | None = None

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_database_url(cls, value: str) -> str:
        return _with_driver(value, "asyncpg") or value

    @field_validator("database_url_unpooled", mode="before")
    @classmethod
    def use_asyncpg_for_unpooled_url(cls, value: str | None) -> str | None:
        return _with_driver(value, "asyncpg")

    @field_validator("database_url_sync", mode="before")
    @classmethod
    def normalize_database_url_sync(cls, value: str) -> str:
        return _with_driver(value, "psycopg") or value

    @property
    def database_url_for_migrations(self) -> str:
        return self.database_url_unpooled or self.database_url

    @property
    def database_url_sync_for_migrations(self) -> str:
        if self.database_url_unpooled:
            return self.database_url_unpooled
        return self.database_url_sync

    # Sécurité JWT
    secret_key: str = "dev_secret_key_changez_en_production"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    refresh_token_expire_days: int = 7

    # CORS
    allowed_origins: str = "http://localhost:3000"

    @property
    def allowed_origins_list(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",")]

    # Stockage médias
    storage_backend: str = "local"
    media_root: str = "/app/media"
    media_url: str = "http://localhost:8000/media/"

    # Admin seed
    admin_email: str = "admin@yemma.tn"
    admin_password: str = "changez_ce_mot_de_passe"

    # Environnement
    environment: str = "development"
    debug: bool = True

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
