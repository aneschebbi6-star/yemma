"""Cookie sessions and CSRF checks for administrative endpoints."""

import hashlib
import hmac
from datetime import UTC, datetime

from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.db.session import get_db
from app.models import AdminUser
from app.models.models import AdminSession

SESSION_COOKIE = "yemma_admin_session"
CSRF_COOKIE = "yemma_admin_csrf"
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


def session_digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def csrf_token(token: str) -> str:
    return hmac.new(get_settings().secret_key.encode(), f"csrf:{token}".encode(), hashlib.sha256).hexdigest()


def require_admin_origin(request: Request) -> None:
    if request.headers.get("origin") not in get_settings().allowed_origins_list:
        raise HTTPException(403, "Origine de la requête non autorisée.")


def require_admin_csrf(request: Request, token: str) -> None:
    supplied = request.headers.get("x-yemma-csrf", "")
    if len(supplied) != 64 or not supplied.isascii() or not hmac.compare_digest(supplied, csrf_token(token)):
        raise HTTPException(403, "Vérification de sécurité de la requête impossible.")


async def get_current_admin(
    request: Request, db: AsyncSession = Depends(get_db),
) -> AdminUser:
    token = request.cookies.get(SESSION_COOKIE, "")
    if len(token) != 43:
        raise HTTPException(401, "Session expirée ou absente.")
    if request.method not in SAFE_METHODS:
        require_admin_origin(request)
        require_admin_csrf(request, token)
    admin = await db.scalar(
        select(AdminUser)
        .join(AdminSession, AdminSession.admin_id == AdminUser.id)
        .where(
            AdminSession.digest == session_digest(token),
            AdminSession.expires_at > datetime.now(UTC),
            AdminUser.is_active.is_(True),
        )
    )
    if admin is None:
        raise HTTPException(401, "Session expirée ou absente.")
    return admin
