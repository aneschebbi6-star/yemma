'use client';

import { adminFetch } from '@/lib/admin-api';

import { useRefreshAdminCounts } from '@/components/AdminMenu';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CircleAlert,
  Image as ImageIcon,
  LoaderCircle,
  Mail,
  MessageSquare,
  Package,
  Plus,
  RefreshCw,
  ShoppingBag,
  UtensilsCrossed,
} from 'lucide-react';
import {
  classifyDueDate,
  getProductAvailabilityStatus,
  isProductOrderable,
  ProductAvailabilityStatus,
  sortActionableOrders,
  TUNIS_TIMEZONE,
} from '@/lib/admin-dashboard';
import { API_ORIGIN } from '@/lib/api';
import { AdminProduct } from '@/types';

type DashboardStats = {
  orders_pending: number;
  orders_confirmed: number;
  orders_preparing: number;
  orders_ready: number;
  quote_requests_new: number;
  products_unavailable: number;
  contact_requests_new: number;
};

type DashboardOrder = {
  id: number;
  order_number: string;
  status: string;
  payment_status: string;
  total: number;
  zone_name: string | null;
  customer: { id: number; name: string; phone: string; email: string | null } | null;
  desired_date: string | null;
  created_at: string;
};

class SessionExpiredError extends Error {
  constructor() {
    super('Votre session administrateur a expiré. Veuillez vous reconnecter.');
    this.name = 'SessionExpiredError';
  }
}

async function fetchAdminData<T>(url: string): Promise<T> {
  let response: Response;
  try {
    response = await adminFetch(url);
  } catch {
    throw new Error('Impossible de joindre le serveur. Vérifiez votre connexion puis réessayez.');
  }
  if (response.status === 401) {
    throw new SessionExpiredError();
  }
  if (!response.ok) {
    let message = `Le serveur a répondu avec une erreur (${response.status}).`;
    try {
      const body = await response.json();
      if (typeof body?.detail === 'string') message = body.detail;
    } catch {
      // Keep HTTP status message when response is not JSON.
    }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

const ORDER_STATUS_META: Record<string, { label: string; style: string }> = {
  pending: { label: 'En attente', style: 'border-[#E6C594] bg-[#FFF7EA] text-[#7A4B12]' },
  confirmed: { label: 'Confirmée', style: 'border-[#B9D5C4] bg-[#EEF7F1] text-[#143C2C]' },
  preparing: { label: 'En préparation', style: 'border-[#E3C88E] bg-[#FDF6E4] text-[#7C5313]' },
  ready: { label: 'Prête', style: 'border-[#9CCBB0] bg-[#E7F5EC] text-[#114229]' },
  delivering: { label: 'En livraison', style: 'border-[#B9C8DC] bg-[#EEF3FA] text-[#1F3A5F]' },
};

const PRODUCT_STATUS_META: Record<ProductAvailabilityStatus, { label: string; style: string }> = {
  available: { label: 'Disponible', style: 'border-[#B9D5C4] bg-[#EEF7F1] text-[#143C2C]' },
  out_of_stock: { label: 'En rupture', style: 'border-[#E8B8AF] bg-[#FDF1EF] text-[#8E2A1E]' },
  unavailable: { label: 'Indisponible', style: 'border-[#E0D5C1] bg-[#F7F3EA] text-[#5C5344]' },
  hidden: { label: 'Masqué', style: 'border-[#DCDEDC] bg-[#F2F3F2] text-[#4F5852]' },
};

function categoryLabel(category: string | null | undefined) {
  const labels: Record<string, string> = {
    snacks: 'Snacks',
    plat: 'Plats',
    plats: 'Plats',
    dessert: 'Desserts',
    packs: 'Packs',
  };
  return category ? labels[category] || category : 'Non classé';
}

function priceFor(product: AdminProduct) {
  const variant = product.variants.find((item) => item.is_default) || product.variants[0];
  return variant?.discounted_price ?? variant?.price;
}

function mediaUrl(value: string) {
  return value.startsWith('/media/') ? `${API_ORIGIN}${value}` : value;
}

function formatTunisDateTime(value: string) {
  return new Intl.DateTimeFormat('fr-TN', {
    timeZone: TUNIS_TIMEZONE,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function formatRefreshTime(date: Date) {
  return new Intl.DateTimeFormat('fr-TN', {
    timeZone: TUNIS_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}

export default function AdminDashboardPage() {
  const refreshAdminCounts = useRefreshAdminCounts();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [orders, setOrders] = useState<DashboardOrder[]>([]);
  const [products, setProducts] = useState<AdminProduct[]>([]);

  const [statsLoaded, setStatsLoaded] = useState(false);
  const [ordersLoaded, setOrdersLoaded] = useState(false);
  const [productsLoaded, setProductsLoaded] = useState(false);

  const [statsError, setStatsError] = useState('');
  const [ordersError, setOrdersError] = useState('');
  const [productsError, setProductsError] = useState('');
  const [sessionExpired, setSessionExpired] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [staleWarning, setStaleWarning] = useState(false);

  const refreshDashboard = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    }
    setStatsError('');
    setOrdersError('');
    setProductsError('');
    setStaleWarning(false);

    const [statsRes, ordersRes, productsRes] = await Promise.allSettled([
      fetchAdminData<DashboardStats>(`/api/v1/admin/dashboard`),
      fetchAdminData<DashboardOrder[]>(`/api/v1/admin/orders`),
      fetchAdminData<AdminProduct[]>(`/api/products`),
    ]);

    const expired = [statsRes, ordersRes, productsRes].some(
      (res) => res.status === 'rejected' && res.reason instanceof SessionExpiredError,
    );
    if (expired) {

      setSessionExpired(true);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    let anySuccess = false;
    let anyFailure = false;

    if (isManualRefresh) void refreshAdminCounts();

    if (statsRes.status === 'fulfilled') {
      setStats(statsRes.value);
      setStatsLoaded(true);
      anySuccess = true;
    } else {
      anyFailure = true;
      setStatsError(
        statsRes.reason instanceof Error
          ? statsRes.reason.message
          : 'Impossible de charger les indicateurs.',
      );
    }

    if (ordersRes.status === 'fulfilled') {
      setOrders(ordersRes.value);
      setOrdersLoaded(true);
      anySuccess = true;
    } else {
      anyFailure = true;
      setOrdersError(
        ordersRes.reason instanceof Error
          ? ordersRes.reason.message
          : 'Impossible de charger les commandes.',
      );
    }

    if (productsRes.status === 'fulfilled') {
      setProducts(productsRes.value);
      setProductsLoaded(true);
      anySuccess = true;
    } else {
      anyFailure = true;
      setProductsError(
        productsRes.reason instanceof Error
          ? productsRes.reason.message
          : 'Impossible de charger le catalogue.',
      );
    }

    if (anySuccess) {
      setLastUpdatedAt(new Date());
    }
    if (anyFailure && (statsLoaded || ordersLoaded || productsLoaded || anySuccess)) {
      setStaleWarning(true);
    }

    setLoading(false);
    setRefreshing(false);
  }, [ordersLoaded, productsLoaded, statsLoaded, refreshAdminCounts]);

  useEffect(() => {
    void refreshDashboard();
  }, [refreshDashboard]);

  const actionableOrders = sortActionableOrders(orders);
  const dueTodayCount = actionableOrders.filter(
    (order) => classifyDueDate(order.desired_date) === 'today',
  ).length;
  const overdueCount = actionableOrders.filter(
    (order) => classifyDueDate(order.desired_date) === 'overdue',
  ).length;
  const priorityOrders = actionableOrders.slice(0, 6);

  const orderableProductsCount = products.filter(isProductOrderable).length;
  const pendingRequestsCount = stats
    ? stats.quote_requests_new + stats.contact_requests_new
    : 0;
  const latestProducts = products.slice(0, 5);

  return (
    <div className="text-[#232524]">
        <main className="mx-auto max-w-[1500px] space-y-6 px-4 py-6 sm:px-7 sm:py-8 lg:px-10">
          {/* En-tête opérationnel compact */}
          <section className="flex flex-col justify-between gap-4 border-b border-[#EDE5D5] pb-5 lg:flex-row lg:items-center">
            <div className="min-w-0">
              <h1 className="font-serif text-2xl font-bold tracking-tight text-[#123328] sm:text-3xl">
                Tableau de bord
              </h1>
              <p className="mt-1 text-xs text-[#556157] sm:text-sm">
                {lastUpdatedAt
                  ? `Dernière actualisation : ${formatRefreshTime(lastUpdatedAt)} (heure de Tunis)`
                  : 'Chargement des données en cours…'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={refreshing || sessionExpired}
                onClick={() => void refreshDashboard(true)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#D8CEBC] bg-white px-4 py-2 text-xs font-semibold text-[#123328] transition hover:bg-[#FAF7F2] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2934B]"
              >
                <RefreshCw
                  aria-hidden="true"
                  className={`h-4 w-4 ${refreshing ? 'animate-spin text-[#C2934B]' : ''}`}
                />
                <span>{refreshing ? 'Actualisation…' : 'Actualiser'}</span>
              </button>

              <Link
                href="/admin/produits"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#C2934B]/60 bg-white px-4 py-2 text-xs font-semibold text-[#123328] transition hover:bg-[#FAF7F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2934B]"
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
                <span>Gérer les produits</span>
              </Link>

              <Link
                href="/admin/commandes"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#123328] px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#1C4738] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2934B]"
              >
                <ShoppingBag aria-hidden="true" className="h-4 w-4 text-[#C2934B]" />
                <span>Ouvrir les commandes</span>
              </Link>
            </div>
          </section>

          {/* Session expirée */}
          {sessionExpired ? (
            <section
              role="alert"
              className="rounded-2xl border border-[#E8B8AF] bg-[#FFF4F2] p-6 text-[#8E2A1E]"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <CircleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
                  <div>
                    <h2 className="text-sm font-bold">Session expirée</h2>
                    <p className="mt-1 text-xs leading-relaxed">
                      Votre session administrateur n’est plus valide. Reconnectez-vous pour accéder aux
                      commandes et au catalogue.
                    </p>
                  </div>
                </div>
                <Link
                  href="/admin/connexion"
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#8E2A1E] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#732117] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2934B]"
                >
                  Se reconnecter <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
              </div>
            </section>
          ) : loading && !statsLoaded && !ordersLoaded && !productsLoaded ? (
            <div
              className="flex min-h-[260px] items-center justify-center rounded-2xl border border-[#EDE5D5] bg-white text-sm text-[#4F5B51]"
              role="status"
            >
              <LoaderCircle aria-hidden="true" className="mr-3 h-5 w-5 animate-spin text-[#C2934B]" />
              Chargement du tableau de bord…
            </div>
          ) : (
            <>
              {/* Alerte de rafraîchissement partiel / données potentiellement datées */}
              {staleWarning && (
                <div
                  role="status"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6C594] bg-[#FFF8EB] px-4 py-3 text-xs text-[#7A4B12]"
                >
                  <div className="flex items-center gap-2.5">
                    <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span>
                      Certaines données n’ont pas pu être actualisées. Les valeurs affichées ci-dessous
                      peuvent dater de la dernière mise à jour réussie.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void refreshDashboard(true)}
                    className="font-semibold underline underline-offset-2 hover:text-[#123328]"
                  >
                    Réessayer
                  </button>
                </div>
              )}

              {/* Indicateurs clés cliquables */}
              <section aria-label="Indicateurs opérationnels" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3">
                <Link
                  href="/admin/commandes?status=pending"
                  className="group admin-dashboard-card rounded-2xl border border-[#EDE5D5] bg-white p-4 transition hover:border-[#C2934B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2934B] sm:p-5"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-[#4F5B51]">
                    <span>Commandes en attente</span>
                    <ShoppingBag
                      aria-hidden="true"
                      className={`h-4 w-4 ${stats && stats.orders_pending > 0 ? 'text-[#B84A27]' : 'text-[#8C5F24]'}`}
                    />
                  </div>
                  <p className="mt-3 text-2xl font-bold tracking-tight text-[#123328]">
                    {statsLoaded && stats ? stats.orders_pending : statsError ? 'Indisponible' : '…'}
                  </p>
                  <p className="mt-1 flex items-center justify-between text-[11px] text-[#556157]">
                    <span>À confirmer auprès du client</span>
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </p>
                </Link>

                <Link
                  href="/admin/commandes?status=preparing"
                  className="group admin-dashboard-card rounded-2xl border border-[#EDE5D5] bg-white p-4 transition hover:border-[#C2934B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2934B] sm:p-5"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-[#4F5B51]">
                    <span>En préparation</span>
                    <UtensilsCrossed aria-hidden="true" className="h-4 w-4 text-[#8C5F24]" />
                  </div>
                  <p className="mt-3 text-2xl font-bold tracking-tight text-[#123328]">
                    {statsLoaded && stats ? stats.orders_preparing : statsError ? 'Indisponible' : '…'}
                  </p>
                  <p className="mt-1 flex items-center justify-between text-[11px] text-[#556157]">
                    <span>Actuellement en cuisine</span>
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </p>
                </Link>

                <Link
                  href="/admin/demandes"
                  className="group admin-dashboard-card rounded-2xl border border-[#EDE5D5] bg-white p-4 transition hover:border-[#C2934B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2934B] sm:p-5"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-[#4F5B51]">
                    <span>Demandes à traiter</span>
                    <MessageSquare
                      aria-hidden="true"
                      className={`h-4 w-4 ${pendingRequestsCount > 0 ? 'text-[#B84A27]' : 'text-[#8C5F24]'}`}
                    />
                  </div>
                  <p className="mt-3 text-2xl font-bold tracking-tight text-[#123328]">
                    {statsLoaded && stats ? pendingRequestsCount : statsError ? 'Indisponible' : '…'}
                  </p>
                  <p className="mt-1 flex items-center justify-between text-[11px] text-[#556157]">
                    <span>
                      {statsLoaded && stats
                        ? `${stats.quote_requests_new} devis · ${stats.contact_requests_new} message${stats.contact_requests_new > 1 ? 's' : ''}`
                        : 'Nouveaux devis et messages'}
                    </span>
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </p>
                </Link>

                <Link
                  href="/admin/produits"
                  className="group admin-dashboard-card rounded-2xl border border-[#EDE5D5] bg-white p-4 transition hover:border-[#C2934B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2934B] sm:p-5"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-[#4F5B51]">
                    <span>Produits commandables</span>
                    <Package aria-hidden="true" className="h-4 w-4 text-[#143C2C]" />
                  </div>
                  <p className="mt-3 text-2xl font-bold tracking-tight text-[#123328]">
                    {productsLoaded
                      ? `${orderableProductsCount} / ${products.length}`
                      : productsError
                        ? 'Indisponible'
                        : '…'}
                  </p>
                  <p className="mt-1 flex items-center justify-between text-[11px] text-[#556157]">
                    <span>Publiés avec variante en stock</span>
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </p>
                </Link>
              </section>

              {/* Section prioritaire : Commandes à traiter */}
              <section
                aria-labelledby="priority-orders-heading"
                className="overflow-hidden rounded-2xl border border-[#EDE5D5] bg-white shadow-[0_12px_35px_-30px_rgba(30,48,36,.35)]"
              >
                <div className="flex flex-col justify-between gap-3 border-b border-[#EDE5D5] p-4 sm:flex-row sm:items-center sm:px-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 id="priority-orders-heading" className="text-base font-semibold text-[#123328]">
                        Commandes à traiter
                      </h2>
                      {ordersLoaded && dueTodayCount > 0 && (
                        <span className="rounded-full border border-[#E6C594] bg-[#FFF7EA] px-2.5 py-0.5 text-[11px] font-semibold text-[#7A4B12]">
                          {dueTodayCount} prévue{dueTodayCount > 1 ? 's' : ''} aujourd’hui
                        </span>
                      )}
                      {ordersLoaded && overdueCount > 0 && (
                        <span className="rounded-full border border-[#E8B8AF] bg-[#FDF1EF] px-2.5 py-0.5 text-[11px] font-semibold text-[#8E2A1E]">
                          {overdueCount} échéance{overdueCount > 1 ? 's' : ''} dépassée{overdueCount > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#556157]">
                      Classées par échéance souhaitée la plus proche (fuseau Africa/Tunis).
                    </p>
                  </div>
                  <Link
                    href="/admin/commandes"
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 self-start rounded-lg px-3 py-2 text-xs font-semibold text-[#123328] transition hover:bg-[#FAF7F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2934B] sm:self-auto"
                  >
                    Toutes les commandes <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {ordersError && !ordersLoaded ? (
                  <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-5 text-xs text-[#8E2A1E]">
                    <span className="flex items-center gap-2">
                      <CircleAlert aria-hidden="true" className="h-4 w-4 shrink-0" />
                      {ordersError}
                    </span>
                    <button
                      type="button"
                      onClick={() => void refreshDashboard(true)}
                      className="rounded-lg border border-[#E8B8AF] px-3 py-1.5 font-semibold hover:bg-[#FFF4F2]"
                    >
                      Réessayer
                    </button>
                  </div>
                ) : priorityOrders.length === 0 ? (
                  <div className="px-5 py-8 text-center">
                    <p className="text-sm font-semibold text-[#123328]">Aucune commande active à traiter</p>
                    <p className="mt-1 text-xs text-[#556157]">
                      Toutes les commandes ont été livrées, annulées ou refusées.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#EDE5D5]">
                    {priorityOrders.map((order) => {
                      const statusMeta = ORDER_STATUS_META[order.status] ?? {
                        label: order.status,
                        style: 'border-[#DCDEDC] bg-[#F2F3F2] text-[#4F5852]',
                      };
                      const bucket = classifyDueDate(order.desired_date);
                      return (
                        <Link
                          key={order.id}
                          href={`/admin/commandes?order=${encodeURIComponent(order.order_number)}`}
                          className="flex flex-col gap-3 px-4 py-3.5 transition hover:bg-[#FAF7F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#C2934B] sm:flex-row sm:items-center sm:justify-between sm:px-5"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-bold text-[#123328]">
                                {order.order_number}
                              </span>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.style}`}
                              >
                                {statusMeta.label}
                              </span>
                              {bucket === 'today' && (
                                <span className="rounded-full border border-[#E6C594] bg-[#FFF7EA] px-2.5 py-0.5 text-[11px] font-semibold text-[#7A4B12]">
                                  Aujourd’hui
                                </span>
                              )}
                              {bucket === 'overdue' && (
                                <span className="rounded-full border border-[#E8B8AF] bg-[#FDF1EF] px-2.5 py-0.5 text-[11px] font-semibold text-[#8E2A1E]">
                                  Échéance dépassée
                                </span>
                              )}
                            </div>
                            <p className="truncate text-xs text-[#3F4A41]">
                              {order.customer?.name || 'Client'}
                              {order.zone_name ? ` · ${order.zone_name}` : ''}
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-4 sm:justify-end">
                            <div className="text-left sm:text-right">
                              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#123328]">
                                <CalendarClock aria-hidden="true" className="h-3.5 w-3.5 text-[#8C5F24]" />
                                {order.desired_date
                                  ? `Souhaitée : ${formatTunisDateTime(order.desired_date)}`
                                  : 'Date à confirmer'}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#556157]">
                                Créée le {formatTunisDateTime(order.created_at)}
                              </p>
                            </div>
                            <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-[#5B665D]" />
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Section Devis & Messages */}
              <section aria-labelledby="requests-heading" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] gap-4">
                <Link
                  href="/admin/demandes?tab=quotes"
                  className="group admin-dashboard-card flex items-center justify-between gap-4 rounded-2xl border border-[#EDE5D5] bg-white p-5 transition hover:border-[#C2934B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2934B]"
                >
                  <div className="min-w-0">
                    <p id="requests-heading" className="text-xs font-semibold uppercase tracking-wider text-[#556157]">
                      Traiteur &amp; Événements
                    </p>
                    <h3 className="mt-1 text-base font-semibold text-[#123328]">Nouveaux devis</h3>
                    <p className="mt-1 text-xs text-[#556157]">
                      {statsLoaded && stats
                        ? stats.quote_requests_new > 0
                          ? `${stats.quote_requests_new} demande${stats.quote_requests_new > 1 ? 's' : ''} en attente de réponse`
                          : 'Aucun nouveau devis en attente'
                        : statsError
                          ? 'Statistique indisponible'
                          : 'Chargement…'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    {statsLoaded && stats && (
                      <span
                        className={`rounded-full px-3 py-1 text-sm font-bold ${
                          stats.quote_requests_new > 0
                            ? 'bg-[#B84A27] text-white'
                            : 'bg-[#FAF7F2] text-[#123328]'
                        }`}
                      >
                        {stats.quote_requests_new}
                      </span>
                    )}
                    <ArrowRight aria-hidden="true" className="h-4 w-4 text-[#5B665D] transition-transform group-hover:translate-x-0.5" />
                  </div>
                </Link>

                <Link
                  href="/admin/demandes?tab=contacts"
                  className="group admin-dashboard-card flex items-center justify-between gap-4 rounded-2xl border border-[#EDE5D5] bg-white p-5 transition hover:border-[#C2934B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2934B]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#556157]">
                      Boîte de réception
                    </p>
                    <h3 className="mt-1 inline-flex items-center gap-2 text-base font-semibold text-[#123328]">
                      <Mail aria-hidden="true" className="h-4 w-4 text-[#8C5F24]" />
                      Nouveaux messages
                    </h3>
                    <p className="mt-1 text-xs text-[#556157]">
                      {statsLoaded && stats
                        ? stats.contact_requests_new > 0
                          ? `${stats.contact_requests_new} message${stats.contact_requests_new > 1 ? 's' : ''} non lu${stats.contact_requests_new > 1 ? 's' : ''}`
                          : 'Aucun nouveau message non lu'
                        : statsError
                          ? 'Statistique indisponible'
                          : 'Chargement…'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    {statsLoaded && stats && (
                      <span
                        className={`rounded-full px-3 py-1 text-sm font-bold ${
                          stats.contact_requests_new > 0
                            ? 'bg-[#B84A27] text-white'
                            : 'bg-[#FAF7F2] text-[#123328]'
                        }`}
                      >
                        {stats.contact_requests_new}
                      </span>
                    )}
                    <ArrowRight aria-hidden="true" className="h-4 w-4 text-[#5B665D] transition-transform group-hover:translate-x-0.5" />
                  </div>
                </Link>
              </section>

              {/* Aperçu compact du catalogue */}
              <section
                aria-labelledby="catalog-preview-heading"
                className="overflow-hidden rounded-2xl border border-[#EDE5D5] bg-white shadow-[0_12px_35px_-30px_rgba(30,48,36,.35)]"
              >
                <div className="flex flex-col justify-between gap-3 border-b border-[#EDE5D5] p-4 sm:flex-row sm:items-center sm:px-5">
                  <div>
                    <h2 id="catalog-preview-heading" className="text-base font-semibold text-[#123328]">
                      Aperçu du catalogue
                    </h2>
                    <p className="mt-1 text-xs text-[#556157]">
                      Disponibilité réelle calculée selon la publication et le stock des variantes.
                    </p>
                  </div>
                  <Link
                    href="/admin/produits"
                    className="inline-flex min-h-[40px] items-center gap-1.5 self-start rounded-lg px-3 py-2 text-xs font-semibold text-[#123328] transition hover:bg-[#FAF7F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2934B] sm:self-auto"
                  >
                    Ouvrir le catalogue <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {productsError && !productsLoaded ? (
                  <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-5 text-xs text-[#8E2A1E]">
                    <span className="flex items-center gap-2">
                      <CircleAlert aria-hidden="true" className="h-4 w-4 shrink-0" />
                      {productsError}
                    </span>
                    <button
                      type="button"
                      onClick={() => void refreshDashboard(true)}
                      className="rounded-lg border border-[#E8B8AF] px-3 py-1.5 font-semibold hover:bg-[#FFF4F2]"
                    >
                      Réessayer
                    </button>
                  </div>
                ) : latestProducts.length ? (
                  <div className="divide-y divide-[#EDE5D5]">
                    {latestProducts.map((product) => {
                      const mainImage = product.images.find((image) => image.is_main) || product.images[0];
                      const availability = getProductAvailabilityStatus(product);
                      const badge = PRODUCT_STATUS_META[availability];
                      return (
                        <Link
                          key={product.id}
                          href="/admin/produits"
                          className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-[#FAF7F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#C2934B] sm:px-5"
                        >
                          <span className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-[#FAF7F2]">
                            {mainImage?.image_url ? (
                              <img src={mediaUrl(mainImage.image_url)} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <span className="grid h-full place-items-center text-[#8C5F24]">
                                <ImageIcon aria-hidden="true" className="h-5 w-5" />
                              </span>
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-semibold text-[#123328] sm:text-sm">
                              {product.name}
                            </span>
                            <span className="mt-0.5 block text-[11px] text-[#556157]">
                              {categoryLabel(product.category)}
                            </span>
                          </span>
                          <span className="hidden text-xs font-semibold text-[#123328] sm:block">
                            {priceFor(product) != null ? `${Number(priceFor(product)).toFixed(3)} TND` : 'Prix à définir'}
                          </span>
                          <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.style}`}>
                            {badge.label}
                          </span>
                          <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-[#5B665D]" />
                        </Link>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-col items-center px-6 py-10 text-center">
                    <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#FAF7F2] text-[#8C5F24]">
                      <Package aria-hidden="true" className="h-5 w-5" />
                    </span>
                    <p className="mt-3 text-sm font-semibold text-[#123328]">Aucun produit pour le moment</p>
                    <p className="mt-1 text-xs text-[#556157]">Ajoutez une première recette à votre catalogue.</p>
                    <Link
                      href="/admin/produits"
                      className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#123328] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1C4738]"
                    >
                      <Plus aria-hidden="true" className="h-3.5 w-3.5" /> Ajouter un produit
                    </Link>
                  </div>
                )}
              </section>
            </>
          )}
        </main>
    </div>
  );
}
