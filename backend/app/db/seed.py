"""Script de peuplement initial (Seed) pour YEMMA."""

import asyncio
from decimal import Decimal

from sqlalchemy import select

from app.core.config import get_settings
from app.core.security import hash_password
from app.db.session import AsyncSessionLocal
from app.models import (
    AdminUser,
    DeliveryZone,
    SiteSetting,
)

settings = get_settings()


async def seed():
    async with AsyncSessionLocal() as session:
        # 1. Administrateur initial
        res = await session.execute(
            select(AdminUser).where(AdminUser.email == settings.admin_email.strip().lower())
        )
        admin = res.scalar_one_or_none()
        if not admin:
            admin = AdminUser(
                email=settings.admin_email.strip().lower(),
                password_hash=hash_password(settings.admin_password),
                full_name="Direction YEMMA",
                is_active=True,
            )
            session.add(admin)
            print(f"[Seed] Administrateur créé: {admin.email}")

        # 2. Zones de livraison
        zones_data = [
            {"name": "Grand Tunis — Zone 1 (La Marsa, Carthage, Gammarth, Sidi Bou Saïd)", "fee": Decimal("7.000"), "min": Decimal("30.000")},
            {"name": "Grand Tunis — Zone 2 (Berges du Lac 1 & 2, Ain Zaghouan, Soukra)", "fee": Decimal("7.000"), "min": Decimal("30.000")},
            {"name": "Grand Tunis — Zone 3 (Centre-ville, Menzah, Ennasr, Ariana)", "fee": Decimal("8.000"), "min": Decimal("40.000")},
            {"name": "Grand Tunis — Zone 4 (Bardo, Manouba, Ben Arous, Mourouj)", "fee": Decimal("10.000"), "min": Decimal("50.000")},
        ]
        for zd in zones_data:
            res = await session.execute(select(DeliveryZone).where(DeliveryZone.name == zd["name"]))
            if not res.scalar_one_or_none():
                session.add(
                    DeliveryZone(
                        name=zd["name"],
                        fee=zd["fee"],
                        minimum_order=zd["min"],
                        is_active=True,
                    )
                )

        # 3. Paramètres du site (le catalogue est importé par Alembic)
        settings_defaults = [
            ("site_name", "YEMMA — Cuisine marocaine authentique"),
            ("whatsapp_number", "+21693080722"),
            ("contact_email", "contact@yemma.tn"),
            ("instagram_url", "https://instagram.com/yemma_tunis"),
            ("operating_city", "Grand Tunis, Tunisie"),
        ]
        for key, val in settings_defaults:
            res = await session.execute(select(SiteSetting).where(SiteSetting.key == key))
            if not res.scalar_one_or_none():
                session.add(SiteSetting(key=key, value=val))

        await session.commit()
        print("[Seed] Base de données YEMMA initialisée avec succès.")


if __name__ == "__main__":
    asyncio.run(seed())
