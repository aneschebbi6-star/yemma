"""Script de peuplement initial (Seed) pour YEMMA."""

import asyncio
from decimal import Decimal

from sqlalchemy import select

from app.core.config import get_settings
from app.core.security import hash_password
from app.db.session import AsyncSessionLocal
from app.models import (
    AdminUser,
    Category,
    DeliveryZone,
    Product,
    ProductImage,
    ProductVariant,
    SiteSetting,
    UnitEnum,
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

        # 3. Catégories
        categories_data = [
            {
                "name": "Pastillas & Feuilletés",
                "slug": "pastillas-et-feuilletees",
                "desc": "Pastillas artisanales traditionnelles au poulet, amandes parfumées et fruits de mer.",
                "sort": 1,
            },
            {
                "name": "Tajines & Mijotés",
                "slug": "tajines-et-mijotes",
                "desc": "Tajines marocains cuits lentement aux épices nobles, pruneaux, abricots et citrons confits.",
                "sort": 2,
            },
            {
                "name": "Couscous Royaux",
                "slug": "couscous-royaux",
                "desc": "Semoule roulée et cuite à la vapeur, viandes tendres et légumes du terroir.",
                "sort": 3,
            },
            {
                "name": "Pâtisseries & Mignardises",
                "slug": "patisseries-et-mignardises",
                "desc": "Cornes de gazelle, chebakia, briouates au miel et fleur d'oranger.",
                "sort": 4,
            },
            {
                "name": "Salades & Entrées Fines",
                "slug": "salades-et-entrees",
                "desc": "Zaalouk d'aubergines, méchouia marocaine et carottes chermoula.",
                "sort": 5,
            },
        ]
        cat_map = {}
        for cd in categories_data:
            res = await session.execute(select(Category).where(Category.slug == cd["slug"]))
            cat = res.scalar_one_or_none()
            if not cat:
                cat = Category(
                    name=cd["name"],
                    slug=cd["slug"],
                    description=cd["desc"],
                    is_active=True,
                    sort_order=cd["sort"],
                )
                session.add(cat)
                await session.flush()
            cat_map[cd["slug"]] = cat

        # 4. Produits signatures
        products_data = [
            {
                "cat_slug": "pastillas-et-feuilletees",
                "name": "Pastilla Royale au Poulet et Amandes",
                "slug": "pastilla-royale-poulet-amandes",
                "category_type": "snacks",
                "taste": "Salé, sucré, croustillant, parfumé",
                "desc": "Feuilles croustillantes dorées, effiloché de poulet fermier mijoté à la cannelle et safran, lit d'amandes grillées concassées, saupoudrée de sucre glace et cannelle.",
                "allergens": "Fruits à coque (amandes), gluten, œufs",
                "ingredients": "Poulet fermier, oignons confits, amandes, cannelle de Ceylan, safran pur, œufs frais, beurre clarified, feuilles de werqa.",
                "variants": [
                    {"name": "Individuelle (Portion)", "price": Decimal("18.500"), "unit": UnitEnum.personne},
                    {"name": "Moyenne (4 personnes)", "price": Decimal("68.000"), "unit": UnitEnum.personne},
                    {"name": "Grande réception (8-10 personnes)", "price": Decimal("135.000"), "unit": UnitEnum.personne},
                ],
                "image": "https://images.unsplash.com/photo-1541518763669-27fef04b14ea?auto=format&fit=crop&w=800&q=80",
            },
            {
                "cat_slug": "tajines-et-mijotes",
                "name": "Tajine d'Agneau aux Pruneaux et Amandes Grillées",
                "slug": "tajine-agneau-pruneaux-amandes",
                "category_type": "plat",
                "taste": "Doux, sucré-salé, épicé",
                "desc": "Souris d'agneau fondante compotée plusieurs heures, réduction de miel et graines de sésame torréfiées.",
                "allergens": "Sésame, fruits à coque (amandes)",
                "ingredients": "Agneau, pruneaux d'Agen, oignons doux, miel pur, cannelle, gingembre frais, safran, amandes mondées.",
                "variants": [
                    {"name": "Portion individuelle", "price": Decimal("32.000"), "unit": UnitEnum.personne},
                    {"name": "Plat convivial (4 personnes)", "price": Decimal("120.000"), "unit": UnitEnum.personne},
                ],
                "image": "https://images.unsplash.com/photo-1541518763669-27fef04b14ea?auto=format&fit=crop&w=800&q=80",
            },
            {
                "cat_slug": "patisseries-et-mignardises",
                "name": "Coffret Cornes de Gazelle Authentiques",
                "slug": "coffret-cornes-de-gazelle",
                "category_type": "dessert",
                "taste": "Sucré, fleur d'oranger, amande",
                "desc": "Finesse absolue de la pâte, cœur riche en pâte d'amande pure distillée à l'eau de fleur d'oranger de Fès.",
                "allergens": "Amandes, gluten",
                "ingredients": "Amandes nobles, eau de fleur d'oranger, gomme arabique, beurre pur, farine fine.",
                "variants": [
                    {"name": "Boîte de 12 pièces", "price": Decimal("28.000"), "unit": UnitEnum.piece},
                    {"name": "Plateau de 24 pièces", "price": Decimal("54.000"), "unit": UnitEnum.piece},
                    {"name": "Au kilogramme", "price": Decimal("75.000"), "unit": UnitEnum.kilo},
                ],
                "image": "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=800&q=80",
            },
        ]

        for pd in products_data:
            res = await session.execute(select(Product).where(Product.slug == pd["slug"]))
            prod = res.scalar_one_or_none()
            if not prod:
                cat = cat_map.get(pd["cat_slug"])
                prod = Product(
                    name=pd["name"],
                    slug=pd["slug"],
                    category_id=cat.id if cat else None,
                    description=pd["desc"],
                    category_type=pd["category_type"],
                    taste=pd["taste"],
                    allergens=pd.get("allergens"),
                    ingredients=pd.get("ingredients"),
                    is_published=True,
                    is_available=True,
                )
                session.add(prod)
                await session.flush()

                # Image
                session.add(
                    ProductImage(
                        product_id=prod.id,
                        image_url=pd["image"],
                        alt_text=pd["name"],
                        sort_order=0,
                        is_main=True,
                    )
                )

                # Variantes
                for index, v in enumerate(pd["variants"]):
                    session.add(
                        ProductVariant(
                            product_id=prod.id,
                            name=v["name"],
                            price=v["price"],
                            unit=v["unit"],
                            is_available=True,
                            is_default=index == 0,
                        )
                    )

        # 5. Site settings de base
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
