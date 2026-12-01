'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  BadgePercent,
  CircleAlert,
  ExternalLink,
  Image as ImageIcon,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Package,
  Plus,
  RefreshCw,
  ShoppingBag,
  ShieldCheck,
  UtensilsCrossed,
} from 'lucide-react';
import YemmaLogo from '@/components/YemmaLogo';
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

const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1').replace(/\/$/, '');
const apiRoot = apiUrl.replace(/\/api\/v1$/, '');

async function fetchAdminData<T>(url: string, token: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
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
  return response.json() as Promise<T>;
}

function categoryLabel(category: string | null | undefined) {
  const labels: Record<string, string> = {
    snacks: 'Snacks',
    plat: 'Plats',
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
  return value.startsWith('/media/') ? `${apiRoot}${value}` : value;
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refreshDashboard = useCallback(async (authToken: string) => {
    setError('');
    try {
      const [dashboardStats, productList] = await Promise.all([
        fetchAdminData<DashboardStats>(`${apiUrl}/admin/dashboard`, authToken),
        fetchAdminData<AdminProduct[]>(`${apiRoot}/api/products`, authToken),
      ]);
      setStats(dashboardStats);
      setProducts(productList);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Impossible de charger le tableau de bord.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const storedToken = localStorage.getItem('yemma_admin_token');
    if (!storedToken) {
      router.replace('/admin/connexion');
      return;
    }
    setToken(storedToken);
    void refreshDashboard(storedToken);
  }, [refreshDashboard, router]);

  const handleLogout = () => {
    localStorage.removeItem('yemma_admin_token');
    router.push('/admin/connexion');
  };

  const activeProducts = products.filter((product) => product.is_active && product.is_available).length;
  const promotions = products.filter((product) => Number(product.discount_percent || 0) > 0).length;
  const latestProducts = products.slice(0, 5);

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
          <Link
            href="/admin/dashboard"
            aria-current="page"
            className="flex items-center gap-3 rounded-xl bg-[#C2934B] px-3 py-3 text-sm font-semibold text-[#123328]"
          >
            <LayoutDashboard className="h-[18px] w-[18px]" />
            Vue d’ensemble
          </Link>
          <Link
            href="/admin/produits"
            className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-white/65 transition hover:bg-white/5 hover:text-white"
          >
            <Package className="h-[18px] w-[18px]" />
            Produits
            <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-xs">{products.length}</span>
          </Link>
          <Link
            href="/admin/commandes"
            className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-white/65 transition hover:bg-white/5 hover:text-white"
          >
            <ShoppingBag className="h-[18px] w-[18px]" />
            Commandes
            {stats?.orders_pending ? (
              <span className="ml-auto rounded-full bg-[#B84A27] px-2 py-0.5 text-xs text-white">
                {stats.orders_pending}
              </span>
            ) : null}
          </Link>
        </nav>

        <div className="mt-auto rounded-2xl border border-white/10 bg-white/[0.04] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#C2934B]">
            <ShieldCheck className="h-4 w-4" />
            Espace sécurisé
          </div>
          <p className="mt-2 text-xs leading-5 text-white/50">
            Votre catalogue et votre activité, réunis au même endroit.
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-4 flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-white/60 transition hover:bg-white/5 hover:text-white"
        >
          <LogOut className="h-[18px] w-[18px]" />
          Déconnexion
        </button>
      </aside>

      <div className="md:pl-[248px]">
        <header className="sticky top-0 z-20 border-b border-[#EDE5D5] bg-white/90 backdrop-blur-md">
          <div className="mx-auto flex h-[68px] max-w-[1500px] items-center justify-between px-4 sm:px-7 lg:px-10">
            <div className="flex items-center gap-3">
              <Link
                href="/admin/produits"
                aria-label="Ouvrir les produits"
                className="flex items-center md:hidden"
              >
                <YemmaLogo className="h-12 w-auto" variant="original" />
              </Link>
              <div>
                <p className="text-[11px] font-medium text-[#879289]">YEMMA / ESPACE DE TRAVAIL</p>
                <p className="text-sm font-semibold text-[#123328]">Vue d’ensemble</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Link
                href="/"
                target="_blank"
                className="hidden items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#68756b] transition hover:bg-[#f2f5ef] hover:text-[#123328] sm:flex"
              >
                Voir le site <ExternalLink className="h-3.5 w-3.5" />
              </Link>
              <div className="hidden h-8 w-px bg-[#EDE5D5] sm:block" />
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-[#FAF7F2] text-xs font-bold text-[#123328]">
                  YA
                </span>
                <span className="hidden text-xs font-semibold text-[#123328] sm:block">Administration</span>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1500px] px-4 py-7 sm:px-7 sm:py-9 lg:px-10">
          <section className="mb-7 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#849285]">
                Espace d’administration
              </p>
              <h1 className="text-3xl font-semibold tracking-[-0.04em] text-[#123328] sm:text-[38px]">
                Bonjour, bienvenue chez YEMMA.
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-[#7b877d]">
                Retrouvez ici l’essentiel de votre activité et gérez votre catalogue.
              </p>
            </div>
            <Link
              href="/admin/produits"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#123328] px-5 py-3 text-sm font-semibold text-white shadow-[0_8px_18px_-8px_rgba(31,48,37,.45)] transition hover:bg-[#123328] focus:outline-none focus:ring-4 focus:ring-[#C2934B]/20"
            >
              <Plus className="h-4 w-4" />
              Gérer les produits
            </Link>
            <Link
              href="/admin/commandes"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#C2934B]/50 bg-white px-5 py-3 text-sm font-semibold text-[#123328] transition hover:bg-[#FAF7F2]"
            >
              <ShoppingBag className="h-4 w-4" />
              Suivre les commandes
            </Link>
          </section>

          {error && (
            <div role="alert" className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-[#f1caca] bg-[#fff4f2] p-4 text-sm text-[#9b3b32]">
              <CircleAlert className="h-4 w-4 shrink-0" />
              <span className="flex-1">{error}</span>
              <button
                type="button"
                onClick={() => {
                  if (token) {
                    setLoading(true);
                    void refreshDashboard(token);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#e7c7c1] px-3 py-2 text-xs font-semibold hover:bg-[#fae8e4]"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Réessayer
              </button>
            </div>
          )}

          {loading && !stats ? (
            <div className="flex min-h-[280px] items-center justify-center rounded-2xl border border-[#EDE5D5] bg-white text-sm text-[#667468]" role="status">
              <LoaderCircle className="mr-3 h-5 w-5 animate-spin text-[#C2934B]" />
              Chargement de votre espace…
            </div>
          ) : (
            <>
              <section className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-[#EDE5D5] bg-white p-4 sm:p-5">
                  <div className="flex items-center justify-between text-xs font-medium text-[#89938a]">
                    Commandes à traiter <ShoppingBag className="h-4 w-4 text-[#8C5F24]" />
                  </div>
                  <p className="mt-3 text-2xl font-semibold tracking-tight text-[#123328]">
                    {stats ? stats.orders_pending : '—'}
                  </p>
                  <p className="mt-1 text-[10px] text-[#9aa39b]">En attente de confirmation</p>
                </div>
                <div className="rounded-2xl border border-[#EDE5D5] bg-white p-4 sm:p-5">
                  <div className="flex items-center justify-between text-xs font-medium text-[#89938a]">
                    En préparation <UtensilsCrossed className="h-4 w-4 text-[#C2934B]" />
                  </div>
                  <p className="mt-3 text-2xl font-semibold tracking-tight text-[#123328]">
                    {stats ? stats.orders_preparing : '—'}
                  </p>
                  <p className="mt-1 text-[10px] text-[#9aa39b]">Commandes en cuisine</p>
                </div>
                <div className="rounded-2xl border border-[#EDE5D5] bg-white p-4 sm:p-5">
                  <div className="flex items-center justify-between text-xs font-medium text-[#89938a]">
                    Produits disponibles <Package className="h-4 w-4 text-[#8C5F24]" />
                  </div>
                  <p className="mt-3 text-2xl font-semibold tracking-tight text-[#123328]">
                    {loading && !products.length ? '…' : `${activeProducts} / ${products.length}`}
                  </p>
                  <p className="mt-1 text-[10px] text-[#9aa39b]">Actifs et disponibles à la commande</p>
                </div>
                <div className="rounded-2xl border border-[#EDE5D5] bg-white p-4 sm:p-5">
                  <div className="flex items-center justify-between text-xs font-medium text-[#89938a]">
                    En promotion <BadgePercent className="h-4 w-4 text-[#B84A27]" />
                  </div>
                  <p className="mt-3 text-2xl font-semibold tracking-tight text-[#123328]">
                    {loading && !products.length ? '…' : promotions}
                  </p>
                  <p className="mt-1 text-[10px] text-[#9aa39b]">Produits avec une remise active</p>
                </div>
              </section>

              <section className="overflow-hidden rounded-2xl border border-[#EDE5D5] bg-white shadow-[0_12px_35px_-30px_rgba(30,48,36,.35)]">
                <div className="flex flex-col justify-between gap-3 border-b border-[#EDE5D5] p-4 sm:flex-row sm:items-center sm:px-5 sm:py-4">
                  <div>
                    <h2 className="text-sm font-semibold text-[#123328]">Produits du catalogue</h2>
                    <p className="mt-1 text-[11px] text-[#89948a]">Un aperçu rapide de vos produits récents.</p>
                  </div>
                  <Link
                    href="/admin/produits"
                    className="inline-flex items-center gap-1.5 self-start rounded-lg px-3 py-2 text-xs font-semibold text-[#123328] transition hover:bg-[#FAF7F2] sm:self-auto"
                  >
                    Ouvrir le catalogue <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {loading && !products.length ? (
                  <div className="flex items-center gap-2 p-6 text-xs text-[#89948a]" role="status">
                    <LoaderCircle className="h-4 w-4 animate-spin" /> Chargement du catalogue…
                  </div>
                ) : latestProducts.length ? (
                  <div className="divide-y divide-[#EDE5D5]">
                    {latestProducts.map((product) => {
                      const mainImage = product.images.find((image) => image.is_main) || product.images[0];
                      const isAvailable = product.is_active && product.is_available;
                      return (
                        <Link
                          key={product.id}
                          href="/admin/produits"
                          className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-[#FAF7F2] sm:px-5"
                        >
                          <span className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-[#FAF7F2]">
                            {mainImage ? (
                              <img src={mediaUrl(mainImage.image_url)} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <span className="grid h-full place-items-center text-[#8C5F24]">
                                <ImageIcon className="h-5 w-5" />
                              </span>
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-semibold text-[#123328]">{product.name}</span>
                            <span className="mt-1 block text-[10px] text-[#929b93]">{categoryLabel(product.category)}</span>
                          </span>
                          <span className="hidden text-xs font-semibold text-[#123328] sm:block">
                            {priceFor(product) != null ? `${Number(priceFor(product)).toFixed(3)} TND` : 'Prix à définir'}
                          </span>
                          <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${isAvailable ? 'bg-[#FAF7F2] text-[#123328]' : 'bg-[#f0f1ef] text-[#7a837c]'}`}>
                            {isAvailable ? 'Disponible' : product.is_active ? 'Indisponible' : 'Masqué'}
                          </span>
                          <ArrowRight className="h-4 w-4 shrink-0 text-[#9aa49a]" />
                        </Link>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-col items-center px-6 py-10 text-center">
                    <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#FAF7F2] text-[#8C5F24]">
                      <Package className="h-5 w-5" />
                    </span>
                    <p className="mt-3 text-sm font-semibold text-[#123328]">Aucun produit pour le moment</p>
                    <p className="mt-1 text-xs text-[#89948a]">Ajoutez une première recette à votre catalogue.</p>
                    <Link href="/admin/produits" className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#123328] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#123328]">
                      <Plus className="h-3.5 w-3.5" /> Ajouter un produit
                    </Link>
                  </div>
                )}
              </section>
            </>
          )}
          <p className="mt-5 text-center text-[10px] text-[#a0a8a0]">
            YEMMA · L’authenticité marocaine, préparée avec soin.
          </p>
        </main>
      </div>
    </div>
  );
}
