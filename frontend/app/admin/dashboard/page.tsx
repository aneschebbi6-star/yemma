'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight, CalendarDays, ChevronDown, CircleAlert, CookingPot, LoaderCircle,
  Mail, MessageSquare, Package, RefreshCw, ShoppingBag, Store, Wallet,
} from 'lucide-react';
import { useRefreshAdminCounts } from '@/components/AdminMenu';
import { adminFetch } from '@/lib/admin-api';
import {
  dashboardReport, getProductAvailabilityStatus, isProductOrderable, serviceDeadline,
  sortActionableOrders, TUNIS_TIMEZONE, type DashboardMetric, type DashboardOrder, type ServiceMode,
} from '@/lib/admin-dashboard';
import type { Access } from '@/lib/accounting';
import type { AdminProduct } from '@/types';
import { Metrics, Trend, formatAmount } from './analytics';
import { OrderList, ProductPhoto, ProductRanking } from './orders';
import styles from './dashboard.module.css';

type Stats = {
  orders_pending: number;
  orders_preparing: number;
  quote_requests_new: number;
  contact_requests_new: number;
};
type Data = {
  stats?: Stats;
  orders?: DashboardOrder[];
  products?: AdminProduct[];
  access?: Access;
  updated?: Date;
};
const availability = { available: 'Disponible', out_of_stock: 'En rupture', unavailable: 'Indisponible', hidden: 'Masqué' };
const refreshTime = new Intl.DateTimeFormat('fr-FR', { timeZone: TUNIS_TIMEZONE, day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

async function get<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await adminFetch(path, { signal });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

function useDashboard() {
  const [data, setData] = useState<Data>({});
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState<string[]>([]);
  const request = useRef<AbortController>();
  const refreshCounts = useRefreshAdminCounts();
  const refresh = useCallback(async (manual = false) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setLoading(true);
    if (manual) void refreshCounts();
    const results = await Promise.allSettled([
      get<DashboardOrder[]>('/api/v1/admin/orders', signal),
      get<Stats>('/api/v1/admin/dashboard', signal),
      get<AdminProduct[]>('/api/products', signal),
      get<Access>('/api/v1/admin/accounting/access', signal),
    ]);
    if (signal.aborted) return;
    const [orders, stats, products, access] = results;
    const sources = ['commandes', 'indicateurs du service', 'catalogue', 'accès comptable'];
    setErrors(sources.filter((_, i) => results[i].status === 'rejected'));
    const updated = new Date();
    setData(old => ({
      orders: orders.status === 'fulfilled' ? orders.value : old.orders,
      updated: orders.status === 'fulfilled' ? updated : old.updated,
      stats: stats.status === 'fulfilled' ? stats.value : old.stats,
      products: products.status === 'fulfilled' ? products.value : old.products,
      access: access.status === 'fulfilled' ? access.value : undefined,
    }));
    setLoading(false);
  }, [refreshCounts]);

  useEffect(() => {
    void refresh();
    return () => request.current?.abort();
  }, [refresh]);
  return { data, loading, errors, refresh };
}

function ServiceLinks({ stats, access, products }: Data) {
  const links = [
    { href: '/admin/commandes?status=pending', label: 'En attente', count: stats?.orders_pending, Icon: ShoppingBag },
    { href: '/admin/commandes?status=preparing', label: 'En cuisine', count: stats?.orders_preparing, Icon: CookingPot },
    { href: '/admin/demandes?tab=quotes', label: 'Nouveaux devis', count: stats?.quote_requests_new, Icon: MessageSquare },
    { href: '/admin/demandes?tab=contacts', label: 'Messages non lus', count: stats?.contact_requests_new, Icon: Mail },
    { href: '/admin/produits', label: 'Commandables', count: products && `${products.filter(isProductOrderable).length} / ${products.length}`, Icon: Package },
  ];
  return <section className={styles.operations}>
    <div className={styles.sectionHead}>
      <h2>Service en cours</h2>
      <div className={styles.shortcuts}>
        <Link href="/admin/comptabilite"><Wallet size={16} aria-hidden /> Ventes et dépenses</Link>
        {access?.role && <Link href="/admin/comptabilite?vue=caisse">Caisse</Link>}
        {access?.role && access.role !== 'cashier' && <Link href="/admin/comptabilite?vue=factures">Factures</Link>}
      </div>
    </div>
    <div className={styles.links}>
      {links.map(({ href, label, count, Icon }) => <Link key={href} href={href}>
        <Icon size={16} aria-hidden />{label}<b>{count ?? '—'}</b>
      </Link>)}
    </div>
    {products && <details>
      <summary>Aperçu du catalogue <ChevronDown size={16} aria-hidden /></summary>
      {products.slice(0, 5).map(product => {
        const variant = product.variants.find(v => v.is_default) ?? product.variants[0];
        const price = variant?.discounted_price ?? variant?.price;
        return <Link className={styles.product} key={product.id} href="/admin/produits">
          <ProductPhoto product={product} /><b>{product.name}</b>
          <span>{price != null ? formatAmount(Number(price)) : 'Prix à définir'}</span>
          <span>{availability[getProductAvailabilityStatus(product)]}</span>
        </Link>;
      })}
      {!products.length && <Link href="/admin/produits">Ajouter un produit</Link>}
    </details>}
  </section>;
}

export default function AdminDashboardPage() {
  const { data, loading, errors, refresh } = useDashboard();
  const { orders, products, updated, access } = data;
  const [days, setDays] = useState(30);
  const [mode, setMode] = useState<ServiceMode>('all');
  const [metric, setMetric] = useState<DashboardMetric>('amount');
  const [showPriority, setShowPriority] = useState(false);
  const report = useMemo(() => orders && updated && dashboardReport(orders, updated, days, mode), [orders, updated, days, mode]);
  const priority = useMemo(() => sortActionableOrders(orders ?? []), [orders]);
  const deadlines = priority.map(order => serviceDeadline(order.desired_date)).filter(Boolean);
  const late = deadlines.filter(deadline => deadline === 'En retard').length;
  return (
    <main className={`service-screen ${styles.dashboard}`}>
      <div className={styles.heading}>
        <div>
          <h1>Vue d’ensemble</h1>
          <div className={styles.subtitle}>
            {updated && <span>Actualisé le {refreshTime.format(updated)} · Tunis</span>}
            {deadlines.length > 0 && <a href="#commandes" onClick={() => setShowPriority(true)} data-urgent={late > 0}>
              {late ? `${late} en retard` : `${deadlines.length} à traiter en priorité`} <ArrowRight size={13} aria-hidden />
            </a>}
          </div>
        </div>
        <div className={styles.filters}>
          <label className={styles.select}>
            <Store size={16} aria-hidden />
            <select aria-label="Mode de service" value={mode} onChange={e => { setMode(e.target.value as ServiceMode); setShowPriority(false); }}>
              <option value="all">Tous les services</option>
              <option value="delivery">Livraison</option>
              <option value="pickup">Retrait</option>
            </select>
            <ChevronDown size={14} aria-hidden />
          </label>
          <label className={styles.select}>
            <CalendarDays size={16} aria-hidden />
            <select aria-label="Période" value={days} onChange={e => { setDays(Number(e.target.value)); setShowPriority(false); }}>
              {[7, 30, 90].map(n => <option key={n} value={n}>{n} derniers jours</option>)}
            </select>
            <ChevronDown size={14} aria-hidden />
          </label>
          <button type="button" className={styles.refresh} aria-label="Actualiser" title="Actualiser" disabled={loading} onClick={() => void refresh(true)}>
            <RefreshCw size={17} className={loading ? 'motion-safe:animate-spin' : ''} aria-hidden />
          </button>
        </div>
      </div>
      {!!errors.length && <div className={styles.alert} role="alert">
        <CircleAlert size={17} aria-hidden />
        <span>Actualisation impossible pour les données suivantes · {errors.join(', ')}. Certaines valeurs peuvent dater de la dernière mise à jour.</span>
        <button disabled={loading} onClick={() => void refresh(true)}>Réessayer</button>
      </div>}
      {loading && !updated ? <div role="status" className={styles.empty}><LoaderCircle className="motion-safe:animate-spin" size={20} /> Chargement du tableau de bord…</div> :
        <>
          {report && <>
            <Metrics report={report} metric={metric} onSelect={setMetric} />
            <div className={styles.analysis}>
              <Trend report={report} metric={metric} onSelect={setMetric} />
              <ProductRanking best={report.best} products={products ?? []} />
            </div>
            <OrderList recent={report.recent} priority={priority} active={showPriority} onChange={setShowPriority} finance={Boolean(access?.role)} />
          </>}
          <ServiceLinks {...data} />
        </>}
    </main>
  );
}
