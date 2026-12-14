from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic import ValidationError, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_SECRET_KEY = "dev_secret_key_changez_en_production"
DEV_ADMIN_PASSWORD = "changez_ce_mot_de_passe"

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
    secret_key: str = DEV_SECRET_KEY
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    refresh_token_expire_days: int = 7

    # CORS
    allowed_origins: str = "http://localhost:3000,http://localhost:3001"

    @property
    def allowed_origins_list(self) -> list[str]:
        origins = [value.strip() for value in self.allowed_origins.split(",") if value.strip()]
        for origin in origins:
            parsed = urlsplit(origin)
            if (
                "*" in origin or parsed.scheme not in {"http", "https"} or not parsed.hostname
                or parsed.username is not None or parsed.path or parsed.query or parsed.fragment
                or (self.is_production and parsed.scheme != "https")
            ):
                raise ValueError("ALLOWED_ORIGINS doit contenir uniquement des origines explicites et valides.")
        return origins

    # Stockage médias
    storage_backend: str = "local"
    media_root: str = "/app/media"
    media_url: str = "http://localhost:8000/media/"

    # Admin seed
    admin_email: str = "admin@yemma.tn"
    admin_password: str = DEV_ADMIN_PASSWORD

    # Environnement
    environment: str = "development"
    debug: bool = True

    @property
    def is_production(self) -> bool:
        return self.environment.strip().lower() == "production"

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if self.is_production:
            secret = (self.secret_key or "").strip()
            if (
                not secret
                or secret == DEV_SECRET_KEY
                or secret.startswith("dev_")
                or len(secret) < 32
            ):
                raise ValueError(
                    "SECRET_KEY invalide ou absente en production (32 caractères minimum, valeur de développement interdite)."
                )
            admin_pw = (self.admin_password or "").strip()
            if not admin_pw or admin_pw == DEV_ADMIN_PASSWORD or len(admin_pw) < 12:
                raise ValueError(
                    "ADMIN_PASSWORD invalide ou absent en production (12 caractères minimum, mot de passe de développement interdit)."
                )
        return self


@lru_cache
def get_settings() -> Settings:
    try:
        settings = Settings()
        settings.allowed_origins_list  # Validate the deployment allowlist at startup.
        return settings
    except (ValidationError, ValueError):
        raise RuntimeError(
            "Configuration Yemma invalide. Vérifiez les URL, origines et paramètres de production."
        ) from None
