"""Activate accounting and provision its first manager on a selected environment."""

import argparse
import asyncio
from datetime import date

from sqlalchemy import select

from app.db.session import AsyncSessionLocal
from app.models.accounting import FinanceRole
from app.models.models import AdminUser
from app.services.accounting import audit, settings, today


async def configure(args):
    async with AsyncSessionLocal.begin() as db:
        config = await settings(db, lock=True)
        if config is None:
            raise SystemExit("Appliquez la migration 0009_accounting avant la configuration.")
        if args.action == "activate":
            if config.cutover:
                raise SystemExit("Une date de bascule est déjà enregistrée.")
            manager = await db.scalar(select(AdminUser).where(
                AdminUser.email == args.manager.strip().lower(), AdminUser.is_active.is_(True),
            ))
            if not manager:
                raise SystemExit("Aucun compte administrateur actif ne correspond à cette adresse.")
            if args.cutover > today():
                raise SystemExit("La bascule doit être effective aujourd’hui ou avoir déjà eu lieu.")
            config.cutover = args.cutover
            db.add(FinanceRole(admin_id=manager.id, role="manager"))
            audit(db, manager.id, "module.activate", config.cutover)
        else:
            if not config.cutover:
                raise SystemExit("La comptabilité n’est pas active.")
            manager = await db.scalar(select(AdminUser).join(FinanceRole).where(
                AdminUser.email == args.manager.strip().lower(), AdminUser.is_active.is_(True),
                FinanceRole.role == "manager",
            ))
            if not manager:
                raise SystemExit("Un gérant actif doit être désigné pour cette opération.")
            config.paused = args.action == "pause"
            audit(db, manager.id, f"module.{args.action}", config.cutover, args.reason)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    activate = sub.add_parser("activate")
    activate.add_argument("--manager", required=True)
    activate.add_argument("--cutover", type=date.fromisoformat, required=True)
    for action in ("pause", "resume"):
        operation = sub.add_parser(action)
        operation.add_argument("--manager", required=True)
        operation.add_argument("--reason", required=True)
    asyncio.run(configure(parser.parse_args()))
    print("Configuration comptable enregistrée.")


if __name__ == "__main__":
    main()
