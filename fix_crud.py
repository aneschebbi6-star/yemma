"""Migrate and repair existing product data for the admin CRUD."""

from __future__ import annotations

import asyncio
import os
import subprocess
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
BACKEND_DIR = ROOT_DIR / "backend"
sys.path.insert(0, str(BACKEND_DIR))
os.chdir(BACKEND_DIR)

from sqlalchemy import text

from app.db.session import AsyncSessionLocal

PATCHES = [
    ("pastilla-royale-poulet-amandes", "snacks", "Salé, sucré, croustillant, parfumé"),
    ("tajine-agneau-pruneaux-amandes", "plat", "Doux, sucré-salé, épicé"),
    ("coffret-cornes-de-gazelle", "dessert", "Sucré, fleur d'oranger, amande"),
]

UNIT_MAP = {
    "portion": "personne",
    "person": "personne",
    "tray": "personne",
    "kg": "kilo",
}


async def fix_all() -> None:
    async with AsyncSessionLocal() as session:
        print("=== Mise à jour des produits signatures ===")
        for slug, category, taste in PATCHES:
            result = await session.execute(
                text(
                    """
                    UPDATE products
                    SET category_type = :category,
                        taste = :taste,
                        is_published = TRUE
                    WHERE slug = :slug
                    """
                ),
                {"category": category, "taste": taste, "slug": slug},
            )
            if result.rowcount:
                print(f"  {slug}: mis à jour")
            else:
                print(f"  {slug}: absent, ignoré")

        await session.execute(
            text(
                """
                INSERT INTO site_settings (key, value, description)
                VALUES ('whatsapp_number', '+21693080722', 'Numéro de contact WhatsApp')
                ON CONFLICT (key)
                DO UPDATE SET value = EXCLUDED.value
                """
            )
        )
        print("\n  Numéro WhatsApp du site : +216 93 080 722")

        print("\n=== Normalisation des unités ===")
        for old_unit, new_unit in UNIT_MAP.items():
            result = await session.execute(
                text(
                    "UPDATE product_variants SET unit = :new WHERE unit = :old"
                ),
                {"new": new_unit, "old": old_unit},
            )
            if result.rowcount:
                print(f"  {old_unit} -> {new_unit}: {result.rowcount} variante(s)")

        print("\n=== Réparation des images principales ===")
        await session.execute(
            text(
                """
                UPDATE product_images AS image
                SET is_main = CASE
                    WHEN image.id = (
                        SELECT candidate.id
                        FROM product_images AS candidate
                        WHERE candidate.product_id = image.product_id
                        ORDER BY candidate.is_main DESC,
                                 candidate.sort_order,
                                 candidate.id
                        LIMIT 1
                    ) THEN TRUE
                    ELSE FALSE
                END
                """
            )
        )

        print("\n=== Réparation des variantes par défaut ===")
        await session.execute(
            text(
                """
                UPDATE product_variants AS variant
                SET is_default = CASE
                    WHEN variant.id = (
                        SELECT candidate.id
                        FROM product_variants AS candidate
                        WHERE candidate.product_id = variant.product_id
                        ORDER BY candidate.is_default DESC,
                                 candidate.sort_order,
                                 candidate.id
                        LIMIT 1
                    ) THEN TRUE
                    ELSE FALSE
                END
                """
            )
        )
        await session.commit()

    await verify_data()


async def verify_data() -> None:
    async with AsyncSessionLocal() as session:
        invalid_units = await session.execute(
            text(
                """
                SELECT DISTINCT unit
                FROM product_variants
                WHERE unit NOT IN ('piece', 'kilo', 'personne')
                """
            )
        )
        invalid_unit_values = [row.unit for row in invalid_units]
        if invalid_unit_values:
            raise RuntimeError(f"Unités incompatibles restantes : {invalid_unit_values}")

        invalid_defaults = await session.execute(
            text(
                """
                SELECT product_id
                FROM product_variants
                GROUP BY product_id
                HAVING SUM(CASE WHEN is_default THEN 1 ELSE 0 END) != 1
                """
            )
        )
        invalid_variant_products = [row.product_id for row in invalid_defaults]
        if invalid_variant_products:
            raise RuntimeError(
                "Produits sans variante par défaut unique : "
                f"{invalid_variant_products}"
            )

        invalid_main_images = await session.execute(
            text(
                """
                SELECT product_id
                FROM product_images
                GROUP BY product_id
                HAVING SUM(CASE WHEN is_main THEN 1 ELSE 0 END) != 1
                """
            )
        )
        invalid_image_products = [row.product_id for row in invalid_main_images]
        if invalid_image_products:
            raise RuntimeError(
                "Produits sans image principale unique : "
                f"{invalid_image_products}"
            )

        products = await session.execute(
            text(
                """
                SELECT slug, category_type, taste, is_published
                FROM products
                ORDER BY created_at, id
                """
            )
        )
        print("\n=== Vérification des produits ===")
        for row in products:
            print(
                f"  {row.slug}: catégorie={row.category_type}, "
                f"goût={row.taste[:30] if row.taste else None}, "
                f"publié={row.is_published}"
            )
        print("  Unités, variantes par défaut et images principales : OK")


def main() -> None:
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=BACKEND_DIR,
        check=True,
    )
    asyncio.run(fix_all())


if __name__ == "__main__":
    main()
