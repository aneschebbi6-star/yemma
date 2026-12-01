'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  CircleAlert,
  ExternalLink,
  LoaderCircle,
  LogOut,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import YemmaLogo from '@/components/YemmaLogo';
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
  status: OrderStatus;
  payment_status: PaymentStatus;
  subtotal: number;
  delivery_fee: number;
  total: number;
  delivery_zone_id: number | null;
  delivery_address: string | null;
  zone_name: string | null;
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

const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1').replace(/\/$/, '');
const apiRoot = apiUrl.replace(/\/api\/v1$/, '');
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

async function request<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
        Authorization: `Bearer ${token}`,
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
    timeStyle: 'short',
  }).format(new Date(value));
}

function formatMoney(value: number) {
  return `${Number(value).toFixed(3)} TND`;
}

function orderStatusLabel(value: string) {
  return orderStatuses.find((status) => status.value === value)?.label || value;
}

const inputClass =
  'mt-1 h-11 w-full rounded-xl border border-[#EDE5D5] bg-white px-3 text-sm text-[#232524] outline-none focus:border-[#C2934B] focus:ring-4 focus:ring-[#C2934B]/10';

export default function AdminOrdersPage() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<AdminOrder | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<OrderDraft>(emptyDraft);

  const refreshOrders = useCallback(async (authToken: string) => {
    const [orderList, productList, deliveryZones] = await Promise.all([
      request<AdminOrder[]>(`${apiUrl}/admin/orders`, authToken),
      request<AdminProduct[]>(`${apiRoot}/api/products`, authToken),
      request<DeliveryZone[]>(`${apiUrl}/admin/delivery-zones`, authToken),
    ]);
    setOrders(orderList);
    setProducts(productList);
    setZones(deliveryZones.filter((zone) => zone.is_active !== false));
  }, []);

  useEffect(() => {
    const storedToken = localStorage.getItem('yemma_admin_token');
    if (!storedToken) {
      router.replace('/admin/connexion');
      return;
    }
    setToken(storedToken);
    refreshOrders(storedToken)
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : 'Impossible de charger les commandes.'),
      )
      .finally(() => setLoading(false));
  }, [refreshOrders, router]);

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
      return matchesStatus && (!normalizedQuery || searchable.includes(normalizedQuery));
    });
  }, [orders, query, statusFilter]);

  const availableVariants = useMemo(
    () =>
      products.flatMap((product) =>
        product.variants.map((variant) => ({
          id: variant.public_id,
          numericId: variant.id,
          label: `${product.name} — ${variant.name}`,
          unit: variant.unit,
        })),
      ),
    [products],
  );
  const canEditItems = !editing || editing.status === 'pending';

  const logout = () => {
    localStorage.removeItem('yemma_admin_token');
    router.push('/admin/connexion');
  };

  const openNew = () => {
    setEditing(null);
    setDraft(emptyDraft());
    setError('');
    setFormOpen(true);
  };

  const openEdit = (order: AdminOrder) => {
    const items = order.items.map((item) => {
      const variant = availableVariants.find((candidate) => candidate.numericId === item.variant_id);
      return { variant_id: variant?.id || '', quantity: item.quantity };
    });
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
    if (!token) return;
    if (canEditItems && draft.items.some((item) => !item.variant_id || item.quantity < 1)) {
      setError('Choisissez une variante et une quantité valide pour chaque article.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = {
        ...draft,
        items: canEditItems ? draft.items : undefined,
        customer_email: draft.customer_email || null,
        delivery_zone_id: draft.delivery_zone_id ? Number(draft.delivery_zone_id) : null,
        delivery_address: draft.delivery_address || null,
        desired_date: draft.desired_date ? new Date(draft.desired_date).toISOString() : null,
        notes: draft.notes || null,
        internal_notes: draft.internal_notes || null,
      };
      await request<AdminOrder>(
        editing
          ? `${apiUrl}/admin/orders/${editing.id}`
          : `${apiUrl}/admin/orders`,
        token,
        {
          method: editing ? 'PUT' : 'POST',
          body: JSON.stringify(payload),
        },
      );
      await refreshOrders(token);
      setFormOpen(false);
      setNotice(editing ? 'Commande modifiée avec succès.' : 'Commande créée avec succès.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'La commande n’a pas pu être enregistrée.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (order: AdminOrder) => {
    if (!token || !window.confirm(`Supprimer définitivement la commande ${order.order_number} ?`)) {
      return;
    }
    setError('');
    setNotice('');
    try {
      await request<void>(`${apiUrl}/admin/orders/${order.id}`, token, { method: 'DELETE' });
      await refreshOrders(token);
      setNotice(`La commande ${order.order_number} a été supprimée.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'La commande n’a pas pu être supprimée.');
    }
  };

  const clearNotice = () => setNotice('');
  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#232524]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col bg-[#123328] px-5 py-6 text-white md:flex">
        <Link href="/" className="flex justify-center px-2" aria-label="Retour au site YEMMA">
          <YemmaLogo className="h-[112px] w-auto" variant="light" />
        </Link>
        <div className="mt-12 px-3 text-[10px] font-semibold uppercase tracking-[0.19em] text-white/40">
          Espace de travail
        </div>
        <nav className="mt-3 space-y-1" aria-label="Navigation principale">
          <Link href="/admin/dashboard" className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-white/65 transition hover:bg-white/5 hover:text-white">
            <ShoppingBag className="h-[18px] w-[18px]" /> Vue d’ensemble
          </Link>
          <Link href="/admin/produits" className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-white/65 transition hover:bg-white/5 hover:text-white">
            <Package className="h-[18px] w-[18px]" /> Produits
          </Link>
          <Link href="/admin/commandes" aria-current="page" className="flex items-center gap-3 rounded-xl bg-[#C2934B] px-3 py-3 text-sm font-semibold text-[#123328]">
            <ShoppingBag className="h-[18px] w-[18px]" /> Commandes
            <span className="ml-auto rounded-full bg-[#123328]/10 px-2 py-0.5 text-xs">{orders.length}</span>
          </Link>
        </nav>
        <div className="mt-auto rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-xs leading-5 text-white/55">
          Suivez les commandes et leur préparation dans un espace sécurisé.
        </div>
        <button type="button" onClick={logout} className="mt-4 flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-white/60 transition hover:bg-white/5 hover:text-white">
          <LogOut className="h-[18px] w-[18px]" /> Déconnexion
        </button>
      </aside>

      <div className="md:pl-[248px]">
        <header className="sticky top-0 z-20 border-b border-[#EDE5D5] bg-white/90 backdrop-blur-md">
          <div className="mx-auto flex h-[68px] max-w-[1500px] items-center justify-between px-4 sm:px-7 lg:px-10">
            <div className="flex items-center gap-3">
              <Link href="/admin/dashboard" className="md:hidden" aria-label="Retour au dashboard">
                <YemmaLogo className="h-12 w-auto" variant="original" />
              </Link>
              <div>
                <p className="text-[11px] font-medium text-[#879289]">YEMMA / COMMANDES</p>
                <p className="text-sm font-semibold text-[#123328]">Suivi des commandes</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Link href="/" target="_blank" className="hidden items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#68756b] hover:bg-[#f2f5ef] sm:flex">
                Voir le site <ExternalLink className="h-3.5 w-3.5" />
              </Link>
              <span className="hidden h-8 w-px bg-[#EDE5D5] sm:block" />
              <span className="hidden text-xs font-semibold text-[#123328] sm:block">Administration</span>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1500px] space-y-6 px-4 py-7 sm:px-7 sm:py-9 lg:px-10">
          <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#849285]">Gestion commerciale</p>
              <h1 className="text-3xl font-semibold tracking-[-0.04em] text-[#123328] sm:text-[38px]">Commandes</h1>
              <p className="mt-2 text-sm leading-6 text-[#7b877d]">Consultez, préparez, modifiez et suivez les commandes clients.</p>
            </div>
            <button type="button" onClick={openNew} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#123328] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1b4837]">
              <Plus className="h-4 w-4" /> Nouvelle commande
            </button>
          </section>

          {error && !formOpen && (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-[#f1caca] bg-[#fff4f2] p-4 text-sm text-[#9b3b32]">
              <CircleAlert className="h-4 w-4 shrink-0" />
              <span className="flex-1">{error}</span>
              <button type="button" onClick={() => { setLoading(true); setError(''); void refreshOrders(token).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Erreur de chargement.')).finally(() => setLoading(false)); }} className="inline-flex items-center gap-1.5 rounded-lg border border-[#e7c7c1] px-3 py-2 text-xs font-semibold">
                <RefreshCw className="h-3.5 w-3.5" /> Réessayer
              </button>
            </div>
          )}
          {notice && (
            <div role="status" className="flex items-center justify-between rounded-xl border border-[#d6e5d7] bg-[#f2f8f2] px-4 py-3 text-sm text-[#123328]">
              {notice}
              <button type="button" onClick={clearNotice} className="ml-3 text-xs font-semibold">Fermer</button>
            </div>
          )}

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
            </div>

            {loading ? (
              <div role="status" className="flex min-h-52 items-center justify-center gap-3 text-sm text-[#667468]">
                <LoaderCircle className="h-5 w-5 animate-spin text-[#C2934B]" /> Chargement des commandes…
              </div>
            ) : visibleOrders.length ? (
              <div className="divide-y divide-[#EDE5D5]">
                {visibleOrders.map((order) => (
                  <article key={order.id} className="p-4 sm:p-5">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-sm font-bold text-[#123328]">{order.order_number}</h2>
                          <span className="rounded-full bg-[#FAF7F2] px-2.5 py-1 text-[10px] font-semibold text-[#536057]">{orderStatusLabel(order.status)}</span>
                          <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${order.payment_status === 'paid' ? 'bg-[#edf7ed] text-[#246238]' : order.payment_status === 'refunded' ? 'bg-[#fff4f2] text-[#9b3b32]' : 'bg-[#f2f3f1] text-[#667468]'}`}>
                            {order.payment_status === 'paid' ? 'Payée' : order.payment_status === 'refunded' ? 'Remboursée' : 'À payer'}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-sm text-[#536057]">{order.customer?.name || 'Client'} · {order.customer?.phone || 'Téléphone indisponible'}</p>
                        <p className="mt-1 text-xs text-[#89948a]">{formatDate(order.created_at)}{order.zone_name ? ` · ${order.zone_name}` : ''}</p>
                      </div>
                      <div className="text-sm lg:w-36 lg:text-right">
                        <p className="font-bold text-[#123328]">{formatMoney(order.total)}</p>
                        <p className="mt-1 text-xs text-[#89948a]">{order.items.length} article{order.items.length === 1 ? '' : 's'}</p>
                      </div>
                      <div className="flex gap-2 lg:justify-end">
                        <button type="button" onClick={() => openEdit(order)} aria-label={`Modifier ${order.order_number}`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#EDE5D5] px-3 text-xs font-semibold text-[#123328] hover:border-[#C2934B]">
                          <Pencil className="h-3.5 w-3.5" /> Gérer
                        </button>
                        {order.payment_status === 'unpaid' && ['pending', 'cancelled', 'refused'].includes(order.status) && (
                          <button type="button" onClick={() => void handleDelete(order)} aria-label={`Supprimer ${order.order_number}`} className="grid h-10 w-10 place-items-center rounded-xl border border-[#f1d8d4] text-[#a1453c] hover:bg-[#fff4f2]">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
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
                <p className="mt-3 text-sm font-semibold text-[#123328]">{orders.length ? 'Aucune commande ne correspond' : 'Aucune commande pour le moment'}</p>
                <p className="mt-1 text-xs text-[#89948a]">{orders.length ? 'Modifiez la recherche ou le filtre de statut.' : 'Les nouvelles commandes apparaîtront ici.'}</p>
              </div>
            )}
          </section>
          <p className="text-center text-[10px] text-[#a0a8a0]">Les prix des articles sont recalculés côté serveur lors de la création ou modification.</p>
        </main>
      </div>

      {formOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#123328]/45" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setFormOpen(false); }}>
          <form onSubmit={handleSave} className="flex h-full w-full max-w-2xl flex-col bg-[#FAF7F2] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#EDE5D5] bg-white px-5 py-4 sm:px-7">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#879289]">{editing ? editing.order_number : 'Nouvelle commande'}</p>
                <h2 className="mt-1 text-lg font-semibold text-[#123328]">{editing ? 'Modifier la commande' : 'Créer une commande'}</h2>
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
                  <select value={draft.delivery_zone_id} onChange={(event) => setField('delivery_zone_id', event.target.value)} className={inputClass}>
                    <option value="">Retrait / sans zone</option>
                    {zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.name} · {formatMoney(zone.fee)}</option>)}
                  </select>
                </label>
                <label className="text-xs font-semibold text-[#536057] sm:col-span-2">Adresse de livraison
                  <textarea maxLength={500} value={draft.delivery_address} onChange={(event) => setField('delivery_address', event.target.value)} className={`${inputClass} min-h-20 py-3`} />
                </label>
                <label className="text-xs font-semibold text-[#536057]">Date souhaitée
                  <input type="datetime-local" value={draft.desired_date} onChange={(event) => setField('desired_date', event.target.value)} className={inputClass} />
                </label>
                <label className="text-xs font-semibold text-[#536057]">Statut de la commande
                  <select value={draft.status} onChange={(event) => setField('status', event.target.value as OrderStatus)} className={inputClass}>
                    {orderStatuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
                  </select>
                </label>
                <label className="text-xs font-semibold text-[#536057] sm:col-span-2">Paiement
                  <select value={draft.payment_status} onChange={(event) => setField('payment_status', event.target.value as PaymentStatus)} className={inputClass}>
                    <option value="unpaid">À payer</option>
                    <option value="paid">Payée</option>
                    <option value="refunded">Remboursée</option>
                  </select>
                </label>
              </section>

              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#123328]">Articles commandés</h3>
                  {canEditItems && <button type="button" onClick={() => setDraft((current) => ({ ...current, items: [...current.items, { variant_id: '', quantity: 1 }] }))} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-[#123328] hover:bg-white"><Plus className="h-3.5 w-3.5" /> Ajouter</button>}
                </div>
                {!canEditItems && <p className="rounded-lg bg-[#f0f1ef] p-3 text-xs text-[#667468]">Les articles sont verrouillés après confirmation pour conserver le détail financier de la commande.</p>}
                {draft.items.map((item, index) => (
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
            <div className="flex justify-end gap-2 border-t border-[#EDE5D5] bg-white px-5 py-4 sm:px-7">
              <button type="button" disabled={saving} onClick={() => setFormOpen(false)} className="rounded-xl border border-[#EDE5D5] px-4 py-2.5 text-xs font-semibold text-[#536057]">Annuler</button>
              <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-[#123328] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-60">
                {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                {saving ? 'Enregistrement…' : 'Enregistrer la commande'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
