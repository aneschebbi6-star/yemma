"""Application FastAPI principale pour YEMMA."""

from __future__ import annotations

import logging
import os
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.admin.routes import router as admin_router
from app.api.v1.admin.accounting import router as accounting_router
from app.api.products import router as product_admin_router
from app.api.v1.public.catalog import router as catalog_router
from app.api.v1.public.orders import router as public_orders_router
from app.core.config import get_settings
from app.core.rate_limit import limit_request
from app.db.session import get_db
from app.models import MediaFile

settings = get_settings()
os.makedirs(settings.media_root, exist_ok=True)

app = FastAPI(
    title="YEMMA API",
    description="API REST officielle de YEMMA — Cuisine marocaine authentique en Tunisie.",
    version="1.0.0",
    docs_url="/docs" if settings.debug and not settings.is_production else None,
    redoc_url="/redoc" if settings.debug and not settings.is_production else None,
)

@app.exception_handler(RequestValidationError)
async def validation_error(_request: Request, error: RequestValidationError):
    return JSONResponse({"detail": [
        {"loc": field["loc"], "msg": "Valeur manquante ou invalide.", "type": field["type"]}
        for field in error.errors()
    ]}, status_code=422)


@app.middleware("http")
async def protect_http_requests(request: Request, call_next):
    try:
        limit_request(request)
        response = await call_next(request)
    except HTTPException as error:
        response = JSONResponse({"detail": error.detail}, status_code=error.status_code, headers=error.headers)
    except Exception as error:
        logging.getLogger("yemma.api").error("Erreur interne de l’API (%s).", type(error).__name__)
        response = JSONResponse({"detail": "Une erreur interne est survenue."}, status_code=500)
    if request.url.path.startswith(("/api/v1/admin", "/api/products", "/api/v1/orders/")):
        response.headers["Cache-Control"] = "no-store"
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "X-Yemma-CSRF", "Idempotency-Key"],
    expose_headers=["Retry-After"],
)

@app.get("/media/{filename}", include_in_schema=False)
async def serve_media_file(filename: str, db: AsyncSession = Depends(get_db)):
    if "/" in filename or "\\" in filename or ".." in filename:
        raise HTTPException(status_code=404, detail="Fichier introuvable.")
    media_root = Path(settings.media_root).resolve()
    local_path = (media_root / filename).resolve()
    if local_path.parent == media_root and local_path.is_file():
        return FileResponse(local_path, headers={"Cache-Control": "public, max-age=31536000, immutable"})

    res = await db.execute(select(MediaFile).where(MediaFile.filename == filename))
    media = res.scalar_one_or_none()
    if media is None:
        raise HTTPException(status_code=404, detail="Fichier introuvable.")

    try:
        media_root.mkdir(parents=True, exist_ok=True)
        local_path.write_bytes(media.data)
    except OSError:
        pass

    return Response(
        content=media.data,
        media_type=media.content_type,
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )

# Inclusion des routes
app.include_router(catalog_router, prefix="/api/v1")
app.include_router(public_orders_router, prefix="/api/v1")
app.include_router(admin_router, prefix="/api/v1")
app.include_router(accounting_router, prefix="/api/v1")
app.include_router(product_admin_router)


@app.get("/health", tags=["Système"])
async def health_check():
    return {"status": "ok", "app": "YEMMA Backend", "version": "1.0.0"}
