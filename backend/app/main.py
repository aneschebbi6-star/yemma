"""Application FastAPI principale pour YEMMA."""

from __future__ import annotations

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.v1.admin.routes import router as admin_router
from app.api.products import router as product_admin_router
from app.api.v1.public.catalog import router as catalog_router
from app.api.v1.public.orders import router as public_orders_router
from app.core.config import get_settings

settings = get_settings()
os.makedirs(settings.media_root, exist_ok=True)

app = FastAPI(
    title="YEMMA API",
    description="API REST officielle de YEMMA — Cuisine marocaine authentique en Tunisie.",
    version="1.0.0",
    docs_url="/docs" if settings.debug else None,
    redoc_url="/redoc" if settings.debug else None,
)

# Configuration CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/media", StaticFiles(directory=settings.media_root), name="media")

# Inclusion des routes
app.include_router(catalog_router, prefix="/api/v1")
app.include_router(public_orders_router, prefix="/api/v1")
app.include_router(admin_router, prefix="/api/v1")
app.include_router(product_admin_router)


@app.get("/health", tags=["Système"])
async def health_check():
    return {"status": "ok", "app": "YEMMA Backend", "version": "1.0.0"}
