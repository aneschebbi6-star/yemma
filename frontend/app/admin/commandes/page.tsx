'use client';

import { serviceDeadline } from '@/lib/admin-dashboard';
import { mapsLink } from '@/lib/delivery';
import { adminFetch } from '@/lib/admin-api';
import { accountingGet, formatDay, methods, movementLabels, type Access } from '@/lib/accounting';
import { Editor, type EditorConfig } from '../comptabilite/ui';
import Link from 'next/link';

import { beginOrderAttempt, finishOrderAttempt, OrderAttemptError, readOrderAttempt, sendOrderAttempt, type OrderAttempt } from '@/lib/order-attempt';
import AdminDialog from '@/components/AdminDialog';

import { useRefreshAdminCounts } from '@/components/AdminMenu';
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  CircleAlert,
  FileText,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import InvoiceModal from '@/components/InvoiceModal';
import { AdminProduct } from '@/types';

type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'delivering'
  | 'delivered'
  | 'cancelled'
  | 'refused';
type PaymentStatus = 'unpaid' | 'paid' | 'refunded';

type OrderItem = {
  id: number;
  product_id: number | null;
  variant_id: number | null;
  product_name: string;
  variant_name: string;
  unit: string;
  quantity: number;
  unit_price: number;
  line_total: number;
};

type AdminOrder = {
  id: number;
  order_number: string;
  version: number;
  status: OrderStatus;
  payment_status: PaymentStatus;
  finance_sale_id?: number | null;
  finance_payment?: string | null;
  finance_refund_due?: string | null;
  finance_remaining?: string | null;
  subtotal: number;
  delivery_fee: number;
  total: number;
  delivery_zone_id: number | null;
  delivery_address: string | null;
  zone_name: string | null;
  delivery_latitude: number | null;
  delivery_longitude: number | null;
  delivery_distance_km: number | null;
  delivery_instructions: string | null;
  fulfillment_method: string | null;
  customer: { id: number; name: string; phone: string; email: string | null } | null;
  items: OrderItem[];
  desired_date: string | null;
  notes: string | null;
  internal_notes: string | null;
  created_at: string;
};

type DeliveryZone = {
  id: number;
  name: string;
  fee: number;
  minimum_order: number | null;
  is_active?: boolean;
};

type OrderItemDraft = { variant_id: string; quantity: number };
type OrderDraft = {
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  delivery_zone_id: string;
  delivery_address: string;
  desired_date: string;
  notes: string;
  internal_notes: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  items: OrderItemDraft[];
};

const orderStatuses: { value: OrderStatus; label: string }[] = [
  { value: 'pending', label: 'En attente' },
  { value: 'confirmed', label: 'Confirmée' },
  { value: 'preparing', label: 'En préparation' },
  { value: 'ready', label: 'Prête' },
  { value: 'delivering', label: 'En livraison' },
  { value: 'delivered', label: 'Livrée' },
  { value: 'cancelled', label: 'Annulée' },
  { value: 'refused', label: 'Refusée' },
];

const ATTEMPT_SLOT = 'yemma.admin.orders.attempt';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await adminFetch(url, {
      ...init,
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,

      },
    });
  } catch {
    throw new Error('Impossible de joindre le serveur. Vérifiez votre connexion puis réessayez.');
  }
  if (!response.ok) {
    let message = `Le serveur a répondu avec une erreur (${response.status}).`;
    try {
      const body = await response.json();
      if (typeof body?.detail === 'string') message = body.detail;
    } catch {
      // Keep the HTTP status message when the server does not return JSON.
    }
    throw new Error(message);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

function emptyDraft(): OrderDraft {
  return {
    customer_name: '',
    customer_phone: '',
    customer_email: '',
    delivery_zone_id: '',
    delivery_address: '',
    desired_date: '',
    notes: '',
    internal_notes: '',
    status: 'pending',
    payment_status: 'unpaid',
    items: [{ variant_id: '', quantity: 1 }],
  };
}

function localDateTime(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('fr-TN', {
    dateStyle: 'medium',
    timeStyle: 'short', timeZone: 'Africa/Tunis',
  }).format(new Date(value));
}

function formatMoney(value: number) {
  return value.toLocaleString('fr-TN', {minimumFractionDigits: 3, maximumFractionDigits: 3}) + ' TND';
}

function orderStatusLabel(value: string) {
  return orderStatuses.find((status) => status.value === value)?.label || value;
}

const inputClass =
  'mt-1 h-11 w-full rounded-xl border border-[#EDE5D5] bg-white px-3 text-sm text-[#232524] outline-none focus:border-[#C2934B] focus:ring-4 focus:ring-[#C2934B]/10';

const paymentState = (order: AdminOrder) => order.finance_payment ?? order.payment_status;
const nextOrderStatus: Partial<Record<OrderStatus, OrderStatus>> = {
  pending: 'confirmed', confirmed: 'preparing', preparing: 'ready', ready: 'delivering', delivering: 'delivered',
};
const paymentLabels: Record<string, string> = { unpaid: 'À payer', paid: 'Payée', partial: 'Partiellement payée', refunded: 'Remboursée', history: 'À rapprocher' };
const deadline = (order: AdminOrder) => !['delivered', 'cancelled', 'refused'].includes(order.status)
  && serviceDeadline(order.desired_date);
function matchesQuick(order: AdminOrder, filter: string) {
  if (filter === 'Urgentes') return Boolean(deadline(order));
  if (filter === 'Acomptes reçus') return paymentState(order) === 'partial';
  if (filter === 'À encaisser') return ['partial', 'unpaid'].includes(paymentState(order)) && !['refused','cancelled'].includes(order.status);
  return true;
}
type OrderFinance = { finance: { movements: { id: number; kind: string; method: keyof typeof methods; amount: string; effective_on: string; reference: string | null }[] } | null };

export default function AdminOrdersPage() {
  const refreshAdminCounts = useRefreshAdminCounts();
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingStatus, setUpdatingStatus] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [quickFilter, setQuickFilter] = useState('Toutes');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [paymentEditor, setPaymentEditor] = useState<EditorConfig | null>(null);
  const [history, setHistory] = useState<{ reference: string; data?: OrderFinance; error?: string } | null>(null);
  const paymentAttempts = useRef(new Map<string, string>());
  const [statusFilter, setStatusFilter] = useState('all');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<AdminOrder | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<AdminOrder | null>(null);
  const [financeAccess, setFinanceAccess] = useState<Access | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [itemsMappedOnOpen, setItemsMappedOnOpen] = useState(false);
  const [draft, setDraft] = useState<OrderDraft>(emptyDraft);
  const submitting = useRef(false);
  const [pendingCreate, setPendingCreate] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void accountingGet<Access>('/access', controller.signal).then(setFinanceAccess).catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    try {
      setPendingCreate(Boolean(readOrderAttempt(ATTEMPT_SLOT)));
    } catch {
      setError('Le stockage de la tentative est inaccessible.');
    }
  }, []);

  const [ordersLoaded, setOrdersLoaded] = useState(false);
  const [referencesError, setReferencesError] = useState(false);
  const [referencesReady, setReferencesReady] = useState(false);

  const refreshOrders = useCallback(async () => {
    setOrders(await request<AdminOrder[]>(`/api/v1/admin/orders`));
    setOrdersLoaded(true);
  }, []);

  const loadReferences = useCallback(async () => {
    try {
      const [productList, deliveryZones] = await Promise.all([
        request<AdminProduct[]>(`/api/products`),
        request<DeliveryZone[]>(`/api/v1/admin/delivery-zones`),
      ]);
      setProducts(productList);
      setZones(deliveryZones.filter((zone) => zone.is_active !== false));
      setReferencesReady(true);
      setReferencesError(false);
    } catch {
      setReferencesError(true);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paramStatus = params.get('status');
    if (paramStatus && orderStatuses.some((item) => item.value === paramStatus)) {
      setStatusFilter(paramStatus);
    }
    const paramOrder = params.get('order');
    if (paramOrder) {
      setQuery(paramOrder);
    }

    void loadReferences();
    refreshOrders()
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : 'Impossible de charger les commandes.'),
      )
      .finally(() => setLoading(false));
  }, [loadReferences, refreshOrders]);

  const visibleOrders = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('fr');
    return orders.filter((order) => {
      const matchesStatus = statusFilter === 'all' || order.status === statusFilter;
      const searchable = [
        order.order_number,
        order.customer?.name,
        order.customer?.phone,
        order.customer?.email,
        order.zone_name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase('fr');
      return matchesQuick(order, quickFilter) && matchesStatus && (paymentFilter === 'all' || paymentState(order) === paymentFilter) && (!normalizedQuery || searchable.includes(normalizedQuery));
    }).sort((a, b) => Number(Boolean(deadline(b))) - Number(Boolean(deadline(a))) || (deadline(a) && deadline(b) ? Date.parse(a.desired_date!) - Date.parse(b.desired_date!) : 0));
  }, [orders, query, statusFilter, paymentFilter, quickFilter]);

  const availableVariants = useMemo(
    () =>
      products.flatMap((product) =>
        product.variants.map((variant) => ({
          id: variant.public_id,
          numericId: variant.id,
          label: `${product.name} — ${variant.filling ? `${variant.filling} · ` : ''}${variant.name}`,
          unit: variant.unit,
        })),
      ),
    [products],
  );
  const hasHistoricalItems = editing?.items.some((item) =>
    !availableVariants.some((variant) => variant.numericId === item.variant_id));
  const canEditItems = referencesReady && (!editing || (itemsMappedOnOpen && editing.status === 'pending' && !hasHistoricalItems));

  const completeCreate = async (attempt: OrderAttempt<{ payload: object }>) => {
    setPendingCreate(true);
    try {
      const order = await sendOrderAttempt<AdminOrder>(`/api/v1/admin/orders`, attempt, adminFetch);
      finishOrderAttempt(ATTEMPT_SLOT, attempt.key);
      setPendingCreate(false);
      return order;
    } catch (reason) {
      if (reason instanceof OrderAttemptError && reason.rejected) {
        finishOrderAttempt(ATTEMPT_SLOT, attempt.key);
        setPendingCreate(false);
      }
      throw reason;
    }
  };

  const openNew = async () => {
    if (submitting.current || (!referencesReady && !pendingCreate)) return;
    submitting.current = true;
    setSaving(true);
    setError('');
    try {
      const pending = readOrderAttempt<{ payload: object }>(ATTEMPT_SLOT);
      if (pending) {
        const order = await completeCreate(pending);
        setOrders((current) => [order, ...current.filter((item) => item.id !== order.id)]);
        void refreshAdminCounts();
        setFormOpen(false);
        setNotice('Commande enregistrée avec succès.');
        return;
      }
      setEditing(null);
      setDraft(emptyDraft());
      setFormOpen(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Impossible de vérifier la commande précédente.');
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  const openEdit = (order: AdminOrder) => {
    const items = order.items.map((item) => {
      const variant = availableVariants.find((candidate) => candidate.numericId === item.variant_id);
      return { variant_id: variant?.id || '', quantity: item.quantity };
    });
    setItemsMappedOnOpen(items.length > 0 && items.every((item) => item.variant_id));
    setEditing(order);
    setDraft({
      customer_name: order.customer?.name || '',
      customer_phone: order.customer?.phone || '',
      customer_email: order.customer?.email || '',
      delivery_zone_id: order.delivery_zone_id ? String(order.delivery_zone_id) : '',
      delivery_address: order.delivery_address || '',
      desired_date: localDateTime(order.desired_date),
      notes: order.notes || '',
      internal_notes: order.internal_notes || '',
      status: order.status,
      payment_status: order.payment_status,
      items: items.length ? items : [{ variant_id: '', quantity: 1 }],
    });
    setError('');
    setFormOpen(true);
  };

  const setField = <K extends keyof OrderDraft>(field: K, value: OrderDraft[K]) =>
    setDraft((current) => ({ ...current, [field]: value }));

  const setItem = (index: number, patch: Partial<OrderItemDraft>) =>
    setDraft((current) => ({
      ...current,
      items: current.items.map((item, currentIndex) =>
        currentIndex === index ? { ...item, ...patch } : item,
      ),
    }));

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current || (!editing && !referencesReady && !pendingCreate)) return;
    submitting.current = true;
    setSaving(true);
    setError('');
    let savedOrder: AdminOrder;
    try {
      const pending = editing ? null : readOrderAttempt<{ payload: object }>(ATTEMPT_SLOT);
      if (pending) {
        savedOrder = await completeCreate(pending);
      } else {
        if (canEditItems && draft.items.some((item) => !item.variant_id || item.quantity < 1)) {
          setError('Choisissez une variante et une quantité valide pour chaque article.');
          return;
        }
        const payload = {
          ...draft,
          items: canEditItems ? draft.items : undefined,
          customer_email: draft.customer_email || null,
          delivery_zone_id: draft.delivery_zone_id ? Number(draft.delivery_zone_id) : null,
          delivery_address: draft.delivery_address || null,
          desired_date: draft.desired_date ? new Date(draft.desired_date).toISOString() : null,
          notes: draft.notes || null,
          internal_notes: draft.internal_notes || null,
          version: editing ? editing.version : undefined,
        };
        savedOrder = editing
          ? await request<AdminOrder>(`/api/v1/admin/orders/${editing.id}`, {
            method: 'PUT', body: JSON.stringify(payload),
          })
          : await completeCreate(beginOrderAttempt(ATTEMPT_SLOT, { payload }));
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'La commande n’a pas pu être enregistrée.');
      return;
    } finally {
      submitting.current = false;
      setSaving(false);
    }

    setOrders((current) =>
      editing
        ? current.map((item) => (item.id === savedOrder.id ? { ...item, ...savedOrder } : item))
        : [savedOrder, ...current.filter((item) => item.id !== savedOrder.id)],
    );
    void refreshAdminCounts();
    setFormOpen(false);
    setNotice(editing ? 'Commande modifiée avec succès.' : 'Commande créée avec succès.');
    setSaving(false);

    try {
      await refreshOrders();
    } catch {
      setError('La commande a bien été enregistrée, mais la liste n’a pas pu être actualisée.');
    }
  };

  const handleDelete = async (order: AdminOrder) => {
    if (!window.confirm(`Supprimer définitivement la commande ${order.order_number} ?`)) {
      return;
    }
    setError('');
    setNotice('');
    try {
      await request<void>(`/api/v1/admin/orders/${order.id}`, { method: 'DELETE' });
      void refreshAdminCounts();
      await refreshOrders();
      setNotice(`La commande ${order.order_number} a été supprimée.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'La commande n’a pas pu être supprimée.');
    }
  };

  const clearNotice = () => setNotice('');
  return (
    <div className="text-[#232524]">
        <main className="service-screen mx-auto max-w-[1500px] space-y-6 px-4 py-7 sm:px-7 sm:py-9 lg:px-10">
          <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#849285]">Gestion commerciale</p>
              <h1 className="text-3xl font-semibold tracking-[-0.04em] text-[#123328] sm:text-[38px]">Commandes</h1>
              <p className="mt-2 text-sm leading-6 text-[#7b877d]">Consultez, préparez, modifiez et suivez les commandes clients.</p>
            </div>
            <button type="button" onClick={() => void openNew()} disabled={saving || (!referencesReady && !pendingCreate)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#123328] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1b4837]">
              <Plus className="h-4 w-4" /> {pendingCreate ? 'Vérifier la commande précédente' : 'Nouvelle commande'}
            </button>
          </section>

          {error && !formOpen && (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-[#f1caca] bg-[#fff4f2] p-4 text-sm text-[#9b3b32]">
              <CircleAlert className="h-4 w-4 shrink-0" />
              <span className="flex-1">{error}</span>
              <button type="button" onClick={() => { setLoading(true); setError(''); void refreshOrders().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Erreur de chargement.')).finally(() => setLoading(false)); }} className="inline-flex items-center gap-1.5 rounded-lg border border-[#e7c7c1] px-3 py-2 text-xs font-semibold">
                <RefreshCw className="h-3.5 w-3.5" /> Réessayer
              </button>
            </div>
          )}
          {referencesError && (
            <div role="status" className="flex items-center gap-3 rounded-xl border border-[#EDE5D5] bg-white px-3 py-2 text-sm text-[#536057]">
              <span className="flex-1">Catalogue ou zones indisponibles. Les commandes enregistrées restent consultables.</span>
              <button type="button" onClick={() => void loadReferences()} className="rounded-lg border border-[#EDE5D5] px-3 py-2 text-xs font-semibold">Réessayer</button>
            </div>
          )}
          {notice && (
            <div role="status" className="flex items-center justify-between rounded-xl border border-[#d6e5d7] bg-[#f2f8f2] px-4 py-3 text-sm text-[#123328]">
              {notice}
              <button type="button" onClick={clearNotice} className="ml-3 text-xs font-semibold">Fermer</button>
            </div>
          )}

          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {['Toutes', 'Urgentes', 'À encaisser', 'Acomptes reçus'].map(label =>
              <button key={label} aria-pressed={quickFilter === label} onClick={() => setQuickFilter(label)}
                className="rounded-xl border border-yemma-ivory-deeper bg-white p-3 text-left text-sm aria-pressed:border-yemma-green aria-pressed:bg-yemma-green aria-pressed:text-white">
                {label}<strong className="mt-1 block text-xl tabular-nums">{ordersLoaded ? orders.filter(order => matchesQuick(order, label)).length : '—'}</strong>
              </button>)}
          </div>
          <section className="overflow-hidden rounded-2xl border border-[#EDE5D5] bg-white">
            <div className="flex flex-col gap-3 border-b border-[#EDE5D5] p-4 sm:flex-row sm:items-center">
              <label className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#97a198]" />
                <span className="sr-only">Rechercher une commande</span>
                <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="N° commande, nom ou téléphone…" className="h-11 w-full rounded-xl border border-[#EDE5D5] bg-[#FAF7F2] pl-10 pr-4 text-sm outline-none focus:border-[#C2934B]" />
              </label>
              <label className="relative">
                <span className="sr-only">Filtrer par statut</span>
                <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filtrer par statut" className="h-11 w-full appearance-none rounded-xl border border-[#EDE5D5] bg-white pl-3 pr-9 text-xs font-medium sm:w-[190px]">
                  <option value="all">Tous les statuts</option>
                  {orderStatuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#879289]" />
              </label>
              <select value={paymentFilter} onChange={event => setPaymentFilter(event.target.value)} aria-label="Filtrer les paiements" className="h-11 rounded-xl border border-[#EDE5D5] bg-white px-3 text-sm">
                <option value="all">Tous les paiements</option>{Object.entries(paymentLabels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </div>

            <div className="flex items-center justify-between gap-2 px-4 py-1 text-sm" role="status">
              {ordersLoaded ? visibleOrders.length + ' commande(s)' : 'Chargement…'}
              <button className="min-h-11 underline" onClick={() => { setQuery(''); setPaymentFilter('all'); setStatusFilter('all'); setQuickFilter('Toutes'); }}>Réinitialiser</button>
            </div>
            {loading ? (
              <div role="status" className="flex min-h-52 items-center justify-center gap-3 text-sm text-[#667468]">
                <LoaderCircle className="h-5 w-5 animate-spin text-[#C2934B]" /> Chargement des commandes…
              </div>
            ) : visibleOrders.length ? (
              <div className="divide-y divide-[#EDE5D5]">
                {visibleOrders.map((order) => (
                  <article key={order.id} className={deadline(order) ? "border-l-4 border-amber-600 bg-amber-50/40 p-4 sm:p-5" : "p-4 sm:p-5"}>
                    {deadline(order) && <p className="mb-2 text-xs font-semibold text-amber-900">{deadline(order)}</p>}
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-sm font-bold text-[#123328]">{order.order_number}</h2>
                          <span className="rounded-full bg-[#FAF7F2] px-2.5 py-1 text-[10px] font-semibold text-[#536057]">Préparation · {orderStatusLabel(order.status)}</span>
                          <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${paymentState(order) === 'paid' ? 'bg-[#edf7ed] text-[#246238]' : paymentState(order) === 'refunded' ? 'bg-[#fff4f2] text-[#9b3b32]' : 'bg-[#f2f3f1] text-[#667468]'}`}>
                            Paiement · {paymentLabels[paymentState(order)]}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-sm text-[#536057]">{order.customer?.name || 'Client'} · {order.customer?.phone || 'Téléphone indisponible'}</p>
                        <p className="mt-1 text-sm">{order.fulfillment_method === 'pickup' ? 'Retrait' : 'Livraison'} · {order.desired_date ? (order.desired_date.length === 10 ? formatDay(order.desired_date) : formatDate(order.desired_date)) : 'Date à confirmer'}</p>
                        {order.delivery_latitude != null && order.delivery_longitude != null && (
                          <details className="mt-2 text-xs leading-6 break-words">
                            <summary className="cursor-pointer font-semibold">Livraison · {formatMoney(order.delivery_fee)} · {Number(order.delivery_distance_km).toFixed(1)} km estimés</summary>
                            <p>{order.delivery_address}</p>
                            <p>{order.delivery_latitude}, {order.delivery_longitude}</p>
                            <div className="flex flex-wrap gap-3 underline">
                              <a target="_blank" rel="noreferrer" href={mapsLink({latitude:order.delivery_latitude,longitude:order.delivery_longitude})}>Voir sur Google Maps</a>
                              <a target="_blank" rel="noreferrer" href={mapsLink({latitude:order.delivery_latitude,longitude:order.delivery_longitude},true)}>Lancer l’itinéraire</a>
                              <button type="button" onClick={async()=>{try {await navigator.clipboard.writeText(order.delivery_address || '');setNotice('Adresse copiée.')} catch {setError('Copie indisponible. Sélectionnez le texte de l’adresse.')}}}>Copier l’adresse</button>
                            </div>
                          </details>
                        )}
                        <p className="mt-1 text-xs text-[#89948a]">{formatDate(order.created_at)}{order.zone_name ? ` · ${order.zone_name}` : ''}</p>
                      </div>
                      <div className="text-sm lg:w-36 lg:text-right">
                        <p className="font-bold text-[#123328]">{formatMoney(order.total)}</p>
                        {order.finance_refund_due && /[1-9]/.test(order.finance_refund_due) && <p className="text-sm font-semibold text-yemma-terracotta-dark">À rembourser · {order.finance_refund_due} TND</p>}
                        {order.finance_remaining != null && <p className="text-xs font-medium text-[#775217]">Reste {formatMoney(Number(order.finance_remaining))}</p>}
                        <p className="mt-1 text-xs text-[#89948a]">{order.items.length} article{order.items.length === 1 ? '' : 's'}</p>
                      </div>
                      <div className="flex flex-wrap gap-2 lg:justify-end">
                        {financeAccess?.role && financeAccess.role !== 'accountant' && !financeAccess.paused && (order.finance_remaining == null || /[1-9]/.test(order.finance_remaining)) && ['partial','unpaid'].includes(paymentState(order)) && !['cancelled','refused'].includes(order.status) && <button type="button"
                          className="rounded-xl bg-[#123B2C] px-3 py-2 text-xs font-semibold text-white" onClick={() => setPaymentEditor({
                            title: 'Encaisser la commande ' + order.order_number, path: '/orders/' + order.id + '/payments',
                            balance: order.finance_remaining ?? undefined,
                            note: 'Confirmez le montant reçu. Pour un acompte, saisissez uniquement la somme versée.',
                            fields: [
                              {name:'effective_on',label:'Date du paiement',type:'date',initial:financeAccess.today},
                              {name:'amount',label:'Montant (TND)',type:'money',initial:order.finance_remaining ?? order.total.toFixed(3)},
                              {name:'method',label:'Mode de paiement',type:'select',options:methods},
                              {name:'reference',label:'Référence (requise hors espèces)',optional:true},
                            ],
                            payload: ({effective_on,...payment}) => ({effective_on,payments:[payment]}),
                          })}>Encaisser</button>}
                        <button
                          type="button"
                          onClick={() => setInvoiceOrder(order)}
                          aria-label={`Ouvrir la facture pour ${order.order_number}`}
                          className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#EDE5D5] px-3 text-xs font-semibold text-[#123328] hover:border-[#C2934B]"
                        >
                          <FileText className="h-3.5 w-3.5" /> Facture
                        </button>
                        {nextOrderStatus[order.status] && <button type="button" disabled={updatingStatus !== null}
                          className="rounded-xl border border-[#EDE5D5] px-3 py-2 text-xs font-semibold disabled:opacity-50"
                          onClick={async () => {
                            const status = order.status === 'ready' && order.fulfillment_method === 'pickup' ? 'delivered' : nextOrderStatus[order.status];
                            setUpdatingStatus(order.id);
                            setError('');
                            try {
                              await request('/api/v1/admin/orders/' + order.id, {
                                method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ status, version: order.version }),
                              });
                              await refreshOrders();
                              setNotice('Statut de la commande mis à jour.');
                            } catch (error) {
                              setError(error instanceof Error ? error.message : String(error));
                            } finally {
                              setUpdatingStatus(null);
                            }
                          }}>Passer à {orderStatuses.find(item => item.value === (order.status === 'ready' && order.fulfillment_method === 'pickup' ? 'delivered' : nextOrderStatus[order.status]))?.label.toLowerCase()}</button>}
                        <details className="rounded-xl border border-[#EDE5D5] bg-white px-3 py-2">
                          <summary className="cursor-pointer text-xs font-semibold">Plus d’actions</summary>
                          <div className="mt-3 flex flex-wrap gap-2">
                        {financeAccess?.enabled && financeAccess.role && (
                          <Link href={`/admin/comptabilite?order=${order.id}`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#EDE5D5] px-3 text-xs font-semibold text-[#123328] hover:border-[#C2934B]">
                            <FileText className="h-3.5 w-3.5" /> Voir dans Comptabilité
                          </Link>
                        )}
                        {financeAccess?.role && <button type="button" className="rounded-xl border border-[#EDE5D5] px-3 py-2 text-xs" onClick={async () => {
                          setHistory({ reference: order.order_number });
                          try {
                            const data = await accountingGet<OrderFinance>('/orders/' + order.id);
                            setHistory(current => current?.reference === order.order_number ? { ...current, data } : current);
                          } catch (error) {
                            setHistory(current => current?.reference === order.order_number ? { ...current, error: String(error) } : current);
                          }
                        }}>Voir les paiements</button>}
                        <button type="button" onClick={() => openEdit(order)} aria-label={`Modifier ${order.order_number}`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#EDE5D5] px-3 text-xs font-semibold text-[#123328] hover:border-[#C2934B]">
                          <Pencil className="h-3.5 w-3.5" /> Modifier la commande
                        </button>
                        {!order.finance_sale_id && order.payment_status === 'unpaid' && ['pending', 'cancelled', 'refused'].includes(order.status) && (
                          <button type="button" onClick={() => void handleDelete(order)} aria-label={`Supprimer ${order.order_number}`} className="grid h-10 w-10 place-items-center rounded-xl border border-[#f1d8d4] text-[#a1453c] hover:bg-[#fff4f2]">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                          </div>
                        </details>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-[#F2EEE6] pt-3 text-xs text-[#667468]">
                      {order.items.map((item) => (
                        <span key={item.id}>{item.quantity} × {item.product_name} — {item.variant_name}</span>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="flex min-h-60 flex-col items-center justify-center px-6 text-center">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#FAF7F2] text-[#8C5F24]"><AlertCircle className="h-5 w-5" /></span>
                <p className="mt-3 text-sm font-semibold text-[#123328]">{!ordersLoaded ? 'Historique indisponible' : orders.length ? 'Aucune commande ne correspond' : 'Aucune commande pour le moment'}</p>
                <p className="mt-1 text-xs text-[#89948a]">{!ordersLoaded ? 'Réessayez de charger les commandes.' : orders.length ? 'Modifiez la recherche ou le filtre de statut.' : 'Les nouvelles commandes apparaîtront ici.'}</p>
              </div>
            )}
          </section>
          <p className="text-center text-[10px] text-[#a0a8a0]">Les prix des articles sont recalculés côté serveur lors de la création ou modification.</p>
        </main>

      {formOpen && (
        <AdminDialog labelledBy="order-form-title" onClose={() => setFormOpen(false)} busy={saving} className="admin-form-dialog">
          <form onSubmit={handleSave} className="flex max-h-full min-h-0 w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-[#FAF7F2] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#EDE5D5] bg-white px-5 py-4 sm:px-7">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#879289]">{editing ? editing.order_number : 'Nouvelle commande'}</p>
                <h2 id="order-form-title" className="mt-1 text-lg font-semibold text-[#123328]">{editing ? 'Modifier la commande' : 'Créer une commande'}</h2>
              </div>
              <button type="button" disabled={saving} onClick={() => setFormOpen(false)} aria-label="Fermer" className="grid h-9 w-9 place-items-center rounded-lg border border-[#EDE5D5] text-[#536057] disabled:opacity-50">×</button>
            </div>
            <div className="flex-1 space-y-6 overflow-y-auto p-5 sm:p-7">
              {error && <div role="alert" className="rounded-xl border border-[#f1caca] bg-[#fff4f2] p-3 text-sm text-[#9b3b32]">{error}</div>}
              <section className="grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-semibold text-[#536057]">Nom du client *
                  <input required minLength={2} maxLength={200} value={draft.customer_name} onChange={(event) => setField('customer_name', event.target.value)} className={inputClass} />
                </label>
                <label className="text-xs font-semibold text-[#536057]">Téléphone *
                  <input required minLength={8} maxLength={30} value={draft.customer_phone} onChange={(event) => setField('customer_phone', event.target.value)} className={inputClass} />
                </label>
                <label className="text-xs font-semibold text-[#536057]">E-mail
                  <input type="email" maxLength={255} value={draft.customer_email} onChange={(event) => setField('customer_email', event.target.value)} className={inputClass} />
                </label>
                <label className="text-xs font-semibold text-[#536057]">Zone de livraison
                  <select disabled={!referencesReady || editing?.delivery_latitude != null} value={draft.delivery_zone_id} onChange={(event) => setField('delivery_zone_id', event.target.value)} className={inputClass}>
                    <option value="">{editing?.delivery_latitude != null ? "Grand Tunis · GPS" : "Retrait / sans zone"}</option>
                    {editing?.delivery_zone_id && !zones.some((zone) => zone.id === editing.delivery_zone_id) && (
                      <option value={editing.delivery_zone_id}>{editing.zone_name || 'Zone historique'}</option>
                    )}
                    {zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.name} · {formatMoney(zone.fee)}</option>)}
                  </select>
                </label>
                <label className="text-xs font-semibold text-[#536057] sm:col-span-2">Adresse de livraison
                  <textarea readOnly={editing?.delivery_latitude != null} maxLength={500} value={draft.delivery_address} onChange={(event) => setField('delivery_address', event.target.value)} className={`${inputClass} min-h-20 py-3`} />
                </label>
                <label className="text-xs font-semibold text-[#536057]">Date souhaitée
                  <input type="datetime-local" value={draft.desired_date} onChange={(event) => setField('desired_date', event.target.value)} className={inputClass} />
                </label>
                <label className="text-xs font-semibold text-[#536057]">Statut de la commande
                  <select value={draft.status} onChange={(event) => setField('status', event.target.value as OrderStatus)} className={inputClass}>
                    {orderStatuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
                  </select>
                </label>
                {financeAccess?.enabled === false && <label className="text-xs font-semibold text-[#536057] sm:col-span-2">Paiement
                  <select value={draft.payment_status} onChange={(event) => setField('payment_status', event.target.value as PaymentStatus)} className={inputClass}>
                    <option value="unpaid">À payer</option>
                    <option value="paid">Payée</option>
                    <option value="refunded">Remboursée</option>
                  </select>
                </label>}
              </section>

              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#123328]">Articles commandés</h3>
                  {canEditItems && <button type="button" onClick={() => setDraft((current) => ({ ...current, items: [...current.items, { variant_id: '', quantity: 1 }] }))} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-[#123328] hover:bg-white"><Plus className="h-3.5 w-3.5" /> Ajouter</button>}
                </div>
                {!canEditItems && editing && (
                  <ul className="space-y-2 rounded-lg bg-[#f0f1ef] p-3 text-xs text-[#536057]">
                    {editing.items.map((item) => (
                      <li key={item.id}>{item.quantity} × {item.product_name} · {item.variant_name} · {formatMoney(item.line_total)}</li>
                    ))}
                  </ul>
                )}
                {canEditItems && draft.items.map((item, index) => (
                  <div key={`${index}-${item.variant_id}`} className="grid grid-cols-[1fr_88px_40px] gap-2">
                    <select required disabled={!canEditItems} value={item.variant_id} onChange={(event) => setItem(index, { variant_id: event.target.value })} className={`${inputClass} min-w-0`} aria-label={`Variante article ${index + 1}`}>
                      <option value="">Choisir un produit / format</option>
                      {availableVariants.map((variant) => <option key={variant.id} value={variant.id}>{variant.label} ({variant.unit})</option>)}
                    </select>
                    <input type="number" min={1} max={100} required disabled={!canEditItems} value={item.quantity} onChange={(event) => setItem(index, { quantity: Number(event.target.value) })} className={inputClass} aria-label={`Quantité article ${index + 1}`} />
                    <button type="button" disabled={!canEditItems || draft.items.length <= 1} onClick={() => setDraft((current) => ({ ...current, items: current.items.filter((_, itemIndex) => itemIndex !== index) }))} aria-label={`Retirer article ${index + 1}`} className="mt-1 grid h-11 place-items-center rounded-xl border border-[#EDE5D5] text-[#a1453c] disabled:opacity-30"><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
              </section>
              <section className="space-y-4">
                <label className="block text-xs font-semibold text-[#536057]">Note client
                  <textarea maxLength={1000} value={draft.notes} onChange={(event) => setField('notes', event.target.value)} className={`${inputClass} min-h-20 py-3`} />
                </label>
                <label className="block text-xs font-semibold text-[#536057]">Note interne
                  <textarea maxLength={2000} value={draft.internal_notes} onChange={(event) => setField('internal_notes', event.target.value)} className={`${inputClass} min-h-20 py-3`} />
                </label>
              </section>
            </div>
            <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-[#EDE5D5] bg-white px-5 py-4 sm:px-7">
              <button type="button" disabled={saving} onClick={() => setFormOpen(false)} className="rounded-xl border border-[#EDE5D5] px-4 py-2.5 text-xs font-semibold text-[#536057]">Annuler</button>
              <button type="submit" formNoValidate={!editing && pendingCreate} disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-[#123328] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-60">
                {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                {saving ? 'Enregistrement…' : !editing && pendingCreate ? 'Vérifier la commande' : 'Enregistrer la commande'}
              </button>
            </div>
          </form>
        </AdminDialog>
      )}
      {paymentEditor && <Editor config={paymentEditor} attempts={paymentAttempts.current} close={() => setPaymentEditor(null)} saved={() => {
        setPaymentEditor(null);
        setNotice('Paiement enregistré dans le journal.');
        void refreshOrders().catch(() => setError('Actualisation des commandes impossible.'));
      }} />}
      {history && <AdminDialog className="overflow-y-auto p-4" labelledBy="order-finance-history" onClose={() => setHistory(null)}>
        <div className="m-auto w-full max-w-lg space-y-3 rounded-2xl bg-white p-6">
          <h2 id="order-finance-history" className="text-lg font-semibold">Paiements · {history.reference}</h2>
          {history.error ? <p role="alert">{history.error}</p> : !history.data ? <p>Chargement…</p> :
            history.data.finance?.movements.length ? <ul className="max-h-72 space-y-2 overflow-auto">{history.data.finance.movements.map(item =>
              <li key={item.id} className="rounded-lg bg-stone-50 p-3 text-sm">{formatDay(item.effective_on)} · {movementLabels[item.kind] ?? item.kind} · {methods[item.method]} · {formatMoney(Number(item.amount))}{item.reference && ' · ' + item.reference}</li>
            )}</ul> : <p>Aucun mouvement enregistré.</p>}
          <button type="button" className="rounded-xl border px-4 py-2" onClick={() => setHistory(null)}>Fermer</button>
        </div>
      </AdminDialog>}
      {invoiceOrder && (
        <InvoiceModal
          order={invoiceOrder}
          onClose={() => setInvoiceOrder(null)}
        />
      )}
    </div>
  );
}
