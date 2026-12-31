import Link from 'next/link';
import { LayoutDashboard, MessageSquare, Package, ShoppingBag, Truck, Wallet } from 'lucide-react';

export const ADMIN_NAV_ITEMS = [
  { page: 'dashboard', label: "Vue d’ensemble", shortLabel: 'Accueil', Icon: LayoutDashboard },
  { page: 'commandes', label: 'Commandes', shortLabel: 'Commandes', Icon: ShoppingBag },
  { page: 'comptabilite', label: 'Comptabilité', shortLabel: 'Comptabilité', Icon: Wallet },
  { page: 'produits', label: 'Produits', shortLabel: 'Produits', Icon: Package },
  { page: 'demandes', label: 'Devis & Messages', shortLabel: 'Demandes', Icon: MessageSquare },
  { page: 'livraison', label: 'Livraison', shortLabel: 'Livraison', Icon: Truck },
] as const;

export type AdminPage = (typeof ADMIN_NAV_ITEMS)[number]['page'];

export default function AdminNavigation({
  current,
  counts,
}: {
  current: AdminPage;
  counts: { commandes: number; demandes: number } | null;
}) {
  return (
    <nav className="mt-3 space-y-1" aria-label="Navigation principale">
      {ADMIN_NAV_ITEMS.map(({ page, label, Icon }) => (
        <Link
          key={page}
          href={`/admin/${page}`}
          prefetch
          aria-current={current === page ? 'page' : undefined}
          className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all duration-200 ease-out hover:translate-x-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2934B] ${
            current === page
              ? 'bg-[#C2934B] font-semibold text-[#123328]'
              : 'text-white/75 hover:bg-white/5 hover:text-white'
          }`}
        >
          <Icon aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
          <span className="min-w-0 flex-1">{label}</span>
          {(page === 'commandes' || page === 'demandes') && (
            counts ? counts[page] > 0 && (
              <span className="shrink-0 rounded-full bg-[#FAF7F2] px-2 py-0.5 text-xs font-bold text-[#123328]"
                aria-label={`${counts[page]} ${page === 'commandes' ? 'en attente' : 'à traiter'}`}
              >
                {counts[page]}
              </span>
            ) : <span className="text-xs" aria-label="Compteur indisponible" title="Compteur indisponible">—</span>
          )}
        </Link>
      ))}
    </nav>
  );
}
