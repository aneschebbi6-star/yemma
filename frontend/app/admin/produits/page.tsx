'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  CircleAlert,
  ExternalLink,
  Image as ImageIcon,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Package,
  Plus,
  Search,
  ShoppingBag,
  ShieldCheck,
  Sparkles,
  Trash2,
  UtensilsCrossed,
  Upload,
  X,
} from 'lucide-react';
import YemmaLogo from '@/components/YemmaLogo';
import { AdminProduct, AdminProductVariant, ProductUnit } from '@/types';

type VariantDraft = {
  id?: number;
  name: string;
  price: string;
  unit: string;
  is_available: boolean;
  is_default: boolean;
  sort_order: number;
  stock_quantity: string;
  track_stock: boolean;
};

type ImageDraft = {
  id?: number;
  image_url: string;
  alt_text: string;
  sort_order: number;
  is_main: boolean;
};

type ProductDraft = {
  name: string;
  slug: string;
  description: string;
  category: string;
  taste: string;
  ingredients: string;
  allergens: string;
  preorder_delay_days: string;
  is_active: boolean;
  is_available: boolean;
  discount_percent: string;
  video_url: string;
  sort_order: number;
  variants: VariantDraft[];
  images: ImageDraft[];
};

const apiRoot = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1').replace(
  /\/api\/v1\/?$/,
  '',
);
const productsEndpoint = `${apiRoot}/api/products`;
const categoryOptions = [
  { value: 'snacks', label: 'Snacks' },
  { value: 'plat', label: 'Plats' },
  { value: 'dessert', label: 'Desserts' },
  { value: 'packs', label: 'Packs' },
];
const categoryFilterOptions = [
  { value: 'all', label: 'Tous les produits' },
  ...categoryOptions,
];
const unitOptions: { value: ProductUnit; label: string }[] = [
  { value: 'piece', label: 'Pièce' },
  { value: 'kilo', label: 'Kilo' },
  { value: 'personne', label: 'Personne' },
];

const inputClass =
  'mt-1.5 w-full rounded-xl border border-[#EDE5D5] bg-white px-3.5 py-3 text-sm text-[#232524] outline-none transition placeholder:text-[#9aa39b] focus:border-[#C2934B] focus:ring-4 focus:ring-[#C2934B]/10';

function emptyDraft(): ProductDraft {
  return {
    name: '',
    slug: '',
    description: '',
    category: 'plat',
    taste: '',
    ingredients: '',
    allergens: '',
    preorder_delay_days: '',
    is_active: true,
    is_available: true,
    discount_percent: '0',
    video_url: '',
    sort_order: 0,
    variants: [
      {
        name: '',
        price: '',
        unit: 'piece',
        is_available: true,
        is_default: true,
        sort_order: 0,
        stock_quantity: '0',
        track_stock: false,
      },
    ],
    images: [],
  };
}

async function request<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (init.body) headers.set('Content-Type', 'application/json');
  let response: Response;
  try {
    response = await fetch(`${productsEndpoint}${path}`, { ...init, headers });
  } catch {
    throw new Error('Impossible de joindre le serveur. Vérifiez votre connexion puis réessayez.');
  }
  if (!response.ok) {
    let message = `Le serveur a répondu avec une erreur (${response.status}).`;
    try {
      const body = await response.json();
      const detail = body?.detail;
      if (Array.isArray(detail)) {
        message = detail.map((item: { msg?: string }) => item.msg || '').filter(Boolean).join(' ');
      } else if (typeof detail === 'string') {
        message = detail;
      }
    } catch {
      // Keep the HTTP status message when the server does not return JSON.
    }
    throw new Error(message);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

function mediaUrl(value: string) {
  return value.startsWith('/media/') ? `${apiRoot}${value}` : value;
}

async function uploadProductImages(files: File[], token: string): Promise<string[]> {
  const formData = new FormData();
  files.forEach((file) => formData.append('files', file));
  let response: Response;
  try {
    response = await fetch(`${productsEndpoint}/images`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
  } catch {
    throw new Error('Impossible de téléverser les images. Vérifiez votre connexion puis réessayez.');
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
  const result = (await response.json()) as { images: { image_url: string }[] };
  return result.images.map((image) => mediaUrl(image.image_url));
}

function draftFromProduct(product: AdminProduct): ProductDraft {
  return {
    name: product.name,
    slug: product.slug,
    description: product.description || '',
    category: product.category || 'plat',
    taste: product.taste || '',
    ingredients: product.ingredients || '',
    allergens: product.allergens || '',
    preorder_delay_days: product.preorder_delay_days?.toString() || '',
    is_active: product.is_active,
    is_available: product.is_available,
    discount_percent: product.discount_percent?.toString() || '0',
    video_url: product.video_url || '',
    sort_order: product.sort_order,
    variants: product.variants.map((variant: AdminProductVariant) => ({
      id: variant.id,
      name: variant.name,
      price: variant.price.toString(),
      unit: variant.unit,
      is_available: variant.is_available,
      is_default: variant.is_default,
      sort_order: variant.sort_order,
      stock_quantity: variant.stock_quantity.toString(),
      track_stock: variant.track_stock,
    })),
    images: product.images.map((image) => ({
      id: image.id,
      image_url: mediaUrl(image.image_url),
      alt_text: image.alt_text || '',
      sort_order: image.sort_order || 0,
      is_main: image.is_main || false,
    })),
  };
}

function formatPrice(value: number | undefined) {
  return `${Number(value || 0).toFixed(3)} TND`;
}

function categoryLabel(value: string | null | undefined) {
  return categoryOptions.find((option) => option.value === value)?.label || value || 'Non classé';
}

export default function AdminProductsPage() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [draft, setDraft] = useState<ProductDraft>(emptyDraft);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [editLoading, setEditLoading] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [imageUploadNotice, setImageUploadNotice] = useState('');
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('name-asc');
  const dialogRef = useRef<HTMLDivElement>(null);

  const refreshProducts = useCallback(async (authToken: string) => {
    const data = await request<AdminProduct[]>('', authToken);
    setProducts(data);
  }, []);

  useEffect(() => {
    const storedToken = localStorage.getItem('yemma_admin_token');
    if (!storedToken) {
      router.replace('/admin/connexion');
      return;
    }
    setToken(storedToken);
    refreshProducts(storedToken)
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : 'Impossible de charger les produits.'),
      )
      .finally(() => setLoading(false));
  }, [refreshProducts, router]);

  const visibleProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('fr');
    return [...products]
      .filter((product) => {
        const matchesQuery =
          !normalizedQuery ||
          [product.name, product.taste, categoryLabel(product.category)]
            .filter(Boolean)
            .some((value) => value?.toLocaleLowerCase('fr').includes(normalizedQuery));
        const matchesCategory = categoryFilter === 'all' || product.category === categoryFilter;
        const matchesStatus =
          statusFilter === 'all' ||
          (statusFilter === 'active'
            ? product.is_active && product.is_available
            : statusFilter === 'unavailable'
              ? product.is_active && !product.is_available
              : !product.is_active);
        return matchesQuery && matchesCategory && matchesStatus;
      })
      .sort((a, b) => {
        const price = (product: AdminProduct) =>
          Number(
            product.variants.find((variant) => variant.is_default)?.discounted_price ??
              product.variants[0]?.discounted_price ??
              product.variants[0]?.price ??
              0,
          );
        if (sortBy === 'price-asc') return price(a) - price(b);
        if (sortBy === 'price-desc') return price(b) - price(a);
        if (sortBy === 'category') return categoryLabel(a.category).localeCompare(categoryLabel(b.category), 'fr');
        return a.name.localeCompare(b.name, 'fr') * (sortBy === 'name-desc' ? -1 : 1);
      });
  }, [products, query, categoryFilter, statusFilter, sortBy]);

  useEffect(() => {
    if (!formOpen) return;
    const previousFocus = document.activeElement;
    const dialog = dialogRef.current;
    dialog?.focus();
    const keepFocusInDialog = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !dialog) return;
      const focusable = dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])',
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', keepFocusInDialog);
    return () => {
      document.removeEventListener('keydown', keepFocusInDialog);
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, [formOpen]);

  const updateDraft = <K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const handleImageUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const files = Array.from(input.files || []);
    input.value = '';
    if (!files.length) return;

    if (files.length > 10) {
      setError('Sélectionnez au maximum 10 images à la fois.');
      return;
    }
    if (draft.images.length + files.length > 30) {
      setError('Un produit peut contenir au maximum 30 images.');
      return;
    }
    const oversizedFile = files.find((file) => file.size > 10 * 1024 * 1024);
    if (oversizedFile) {
      setError(`« ${oversizedFile.name} » dépasse la limite de 10 Mo.`);
      return;
    }
    const allowedFileName = /\.(jpe?g|png|webp)$/i;
    const unsupportedFile = files.find((file) => !allowedFileName.test(file.name));
    if (unsupportedFile) {
      setError(`Format non pris en charge pour « ${unsupportedFile.name} ». Utilisez JPG, PNG ou WEBP.`);
      return;
    }

    setUploadingImages(true);
    setError('');
    setImageUploadNotice('');
    try {
      const uploadedUrls = await uploadProductImages(files, token);
      setDraft((current) => ({
        ...current,
        images: [
          ...current.images.map((image) =>
            !current.images.some((item) => item.is_main && item.image_url.trim()) && image.is_main
              ? { ...image, is_main: false }
              : image,
          ),
          ...uploadedUrls.map((imageUrl, index) => ({
            image_url: imageUrl,
            alt_text: files[index].name.replace(/\.[^.]+$/, ''),
            sort_order: current.images.length + index,
            is_main:
              !current.images.some((image) => image.is_main && image.image_url.trim()) &&
              index === 0,
          })),
        ],
      }));
      setError('');
      setImageUploadNotice(
        `${uploadedUrls.length} image${uploadedUrls.length > 1 ? 's' : ''} importée${uploadedUrls.length > 1 ? 's' : ''}.`,
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Impossible d’importer les images.');
    } finally {
      setUploadingImages(false);
    }
  };

  const resetForm = () => {
    if (uploadingImages) return;
    setDraft(emptyDraft());
    setEditingId(null);
    setFormOpen(false);
    setError('');
    setImageUploadNotice('');
  };

  const openNewProduct = () => {
    resetForm();
    setNotice('');
    setFormOpen(true);
  };

  const editProduct = async (id: number) => {
    setError('');
    setNotice('');
    setEditLoading(true);
    try {
      const product = await request<AdminProduct>(`/${id}`, token);
      setDraft(draftFromProduct(product));
      setEditingId(product.id);
      setFormOpen(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Impossible de charger ce produit.');
    } finally {
      setEditLoading(false);
    }
  };

  const submitProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.images.length || !draft.images.some((image) => image.image_url.trim())) {
      setError('Ajoutez au moins une image et désignez-la comme image principale.');
      return;
    }
    if (!draft.images.some((image) => image.is_main && image.image_url.trim())) {
      setError('Désignez une image valide comme image principale.');
      return;
    }
    if (!draft.variants.length || !draft.variants.some((variant) => variant.is_default)) {
      setError('Désignez une variante par défaut avant de continuer.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    const payload = {
      ...draft,
      name: draft.name.trim(),
      slug: draft.slug.trim() || undefined,
      description: draft.description.trim(),
      taste: draft.taste.trim(),
      ingredients: draft.ingredients.trim() || null,
      allergens: draft.allergens.trim() || null,
      preorder_delay_days: draft.preorder_delay_days ? Number(draft.preorder_delay_days) : null,
      discount_percent: Number(draft.discount_percent),
      video_url: draft.video_url.trim() || null,
      variants: draft.variants.map((variant, index) => ({
        ...variant,
        name: variant.name.trim(),
        price: Number(variant.price),
        stock_quantity: Number(variant.stock_quantity),
        sort_order: index,
      })),
      images: draft.images.map((image, index) => ({
        ...image,
        image_url: image.image_url.trim(),
        alt_text: image.alt_text.trim() || null,
        sort_order: index,
      })),
    };

    try {
      await request<AdminProduct>(editingId ? `/${editingId}` : '', token, {
        method: editingId ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      setNotice(editingId ? 'Produit modifié avec succès.' : 'Produit ajouté avec succès.');
      resetForm();
      try {
        await refreshProducts(token);
      } catch (reason) {
        setError(
          reason instanceof Error
            ? `Le produit a été enregistré, mais la liste n’a pas pu être actualisée : ${reason.message}`
            : 'Le produit a été enregistré, mais la liste n’a pas pu être actualisée.',
        );
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Impossible d’enregistrer le produit.');
    } finally {
      setSaving(false);
    }
  };

  const deleteProduct = async (product: AdminProduct) => {
    if (!window.confirm(`Supprimer « ${product.name} » ? Cette opération ne peut pas être annulée.`)) {
      return;
    }
    setError('');
    setNotice('');
    try {
      await request<void>(`/${product.id}`, token, { method: 'DELETE' });
      setProducts((current) => current.filter((item) => item.id !== product.id));
      setNotice(`« ${product.name} » a été supprimé.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Impossible de supprimer ce produit.');
    }
  };

  const setVariant = (index: number, patch: Partial<VariantDraft>) => {
    updateDraft(
      'variants',
      draft.variants.map((variant, currentIndex) => ({
        ...variant,
        ...(currentIndex === index ? patch : {}),
        ...(patch.is_default && currentIndex !== index ? { is_default: false } : {}),
      })),
    );
  };

  const moveItem = <T,>(items: T[], index: number, direction: -1 | 1): T[] => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return items;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  };

  const handleLogout = () => {
    localStorage.removeItem('yemma_admin_token');
    router.push('/admin/connexion');
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FAF7F2] text-[#123328]">
        <div className="flex items-center gap-3 text-sm font-medium">
          <LoaderCircle className="h-5 w-5 animate-spin text-[#C2934B]" />
          Chargement du catalogue…
        </div>
      </main>
    );
  }

  const activeCount = products.filter((product) => product.is_active).length;
  const discountedCount = products.filter((product) => Number(product.discount_percent) > 0).length;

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
            className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-white/65 transition hover:bg-white/5 hover:text-white"
          >
            <LayoutDashboard className="h-[18px] w-[18px]" />
            Vue d’ensemble
          </Link>
          <Link
            href="/admin/produits"
            aria-current="page"
            className="flex items-center gap-3 rounded-xl bg-[#C2934B] px-3 py-3 text-sm font-semibold text-[#123328] shadow-sm"
          >
            <Package className="h-[18px] w-[18px]" />
            Produits
            <span className="ml-auto rounded-full bg-[#123328]/10 px-2 py-0.5 text-xs">
              {products.length}
            </span>
          </Link>
          <Link
            href="/admin/commandes"
            className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-white/65 transition hover:bg-white/5 hover:text-white"
          >
            <ShoppingBag className="h-[18px] w-[18px]" />
            Commandes
          </Link>
        </nav>

        <div className="mt-auto rounded-2xl border border-white/10 bg-white/[0.04] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#C2934B]">
            <ShieldCheck className="h-4 w-4" />
            Espace sécurisé
          </div>
          <p className="mt-2 text-xs leading-5 text-white/50">
            Votre catalogue est synchronisé avec le menu YEMMA.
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
                href="/admin/dashboard"
                aria-label="Tableau de bord"
                className="flex items-center md:hidden"
              >
                <YemmaLogo className="h-12 w-auto" variant="original" />
              </Link>
              <div>
                <p className="text-[11px] font-medium text-[#879289]">YEMMA / CATALOGUE</p>
                <p className="text-sm font-semibold text-[#123328]">Gestion des produits</p>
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
                <span className="hidden text-xs font-semibold text-[#123328] sm:block">
                  Administration
                </span>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1500px] px-4 py-7 sm:px-7 sm:py-9 lg:px-10">
          <section className="mb-7 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-[#FAF7F2] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#123328]">
                <Sparkles className="h-3 w-3" />
                Votre vitrine, en un regard
              </div>
              <h1 className="text-3xl font-semibold tracking-[-0.04em] text-[#123328] sm:text-[38px]">
                Le catalogue
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-[#7b877d]">
                Organisez vos recettes, leurs variantes et leur présence sur le menu.
              </p>
            </div>
            <button
              type="button"
              onClick={openNewProduct}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#123328] px-5 py-3 text-sm font-semibold text-white shadow-[0_8px_18px_-8px_rgba(31,48,37,.45)] transition hover:bg-[#123328] focus:outline-none focus:ring-4 focus:ring-[#C2934B]/20"
            >
              <Plus className="h-4 w-4" />
              Ajouter un produit
            </button>
          </section>

          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-3 rounded-xl border border-[#f1caca] bg-[#fff4f2] p-4 text-sm text-[#9b3b32]"
            >
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="flex-1">{error}</span>
              <button
                type="button"
                aria-label="Fermer le message d’erreur"
                onClick={() => setError('')}
                className="rounded p-0.5 hover:bg-[#f9e3df]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          {notice && (
            <div
              role="status"
              className="mb-5 flex items-center gap-3 rounded-xl border border-[#E8C88A] bg-[#FAF7F2] p-4 text-sm text-[#42653f]"
            >
              <Check className="h-4 w-4 shrink-0" />
              {notice}
            </div>
          )}

          <section className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#EDE5D5] bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between text-xs font-medium text-[#89938a]">
                Produits au catalogue <Package className="h-4 w-4 text-[#8C5F24]" />
              </div>
              <p className="mt-3 text-2xl font-semibold tracking-tight text-[#123328]">{products.length}</p>
            </div>
            <div className="rounded-2xl border border-[#EDE5D5] bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between text-xs font-medium text-[#89938a]">
                En ligne <span className="h-2 w-2 rounded-full bg-[#123328]" />
              </div>
              <p className="mt-3 text-2xl font-semibold tracking-tight text-[#123328]">{activeCount}</p>
            </div>
            <div className="rounded-2xl border border-[#EDE5D5] bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between text-xs font-medium text-[#89938a]">
                En promotion <span className="text-sm font-semibold text-[#B84A27]">%</span>
              </div>
              <p className="mt-3 text-2xl font-semibold tracking-tight text-[#123328]">{discountedCount}</p>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-[#EDE5D5] bg-white shadow-[0_12px_35px_-30px_rgba(30,48,36,.35)]">
            <div className="space-y-4 border-b border-[#EDE5D5] p-4 sm:p-5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <label className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#97a198]" />
                  <span className="sr-only">Rechercher un produit</span>
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Rechercher par nom, goût, catégorie…"
                    className="h-11 w-full rounded-xl border border-[#EDE5D5] bg-[#FAF7F2] pl-10 pr-4 text-sm outline-none transition placeholder:text-[#a0a9a1] focus:border-[#C2934B] focus:ring-4 focus:ring-[#C2934B]/10"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2 sm:flex">
                  <label className="relative">
                    <span className="sr-only">Filtrer par statut</span>
                    <select
                      value={statusFilter}
                      onChange={(event) => setStatusFilter(event.target.value)}
                      className="h-11 w-full appearance-none rounded-xl border border-[#EDE5D5] bg-white px-3 pr-8 text-xs font-medium text-[#536057] outline-none focus:border-[#C2934B] sm:w-[130px]"
                      aria-label="Filtrer par statut"
                    >
                      <option value="all">Tous les statuts</option>
                      <option value="active">En ligne</option>
                      <option value="unavailable">Indisponibles</option>
                      <option value="inactive">Masqués</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#879289]" />
                  </label>
                  <label className="relative col-span-2 sm:col-span-1">
                    <span className="sr-only">Trier les produits</span>
                    <select
                      value={sortBy}
                      onChange={(event) => setSortBy(event.target.value)}
                      className="h-11 w-full appearance-none rounded-xl border border-[#EDE5D5] bg-white px-3 pr-8 text-xs font-medium text-[#536057] outline-none focus:border-[#C2934B] sm:w-[150px]"
                      aria-label="Trier les produits"
                    >
                      <option value="name-asc">Nom : A à Z</option>
                      <option value="name-desc">Nom : Z à A</option>
                      <option value="price-asc">Prix croissant</option>
                      <option value="price-desc">Prix décroissant</option>
                      <option value="category">Catégorie</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#879289]" />
                  </label>
                </div>
              </div>
              <div
                role="group"
                aria-label="Filtrer par catégorie"
                className="flex flex-wrap gap-2"
              >
                {categoryFilterOptions.map((option) => {
                  const isSelected = categoryFilter === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setCategoryFilter(option.value)}
                      className={`rounded-full border px-4 py-2 text-[10px] font-semibold uppercase tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2934B] ${
                        isSelected
                          ? 'border-[#123328] bg-[#123328] text-[#C2934B]'
                          : 'border-[#EDE5D5] bg-white text-[#536057] hover:border-[#C2934B] hover:bg-[#FAF7F2]'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {visibleProducts.length ? (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[980px] text-left">
                    <thead className="bg-[#FAF7F2] text-[10px] font-semibold uppercase tracking-[0.12em] text-[#929c93]">
                      <tr>
                        <th scope="col" className="px-5 py-3.5">Produit</th>
                        <th scope="col" className="px-4 py-3.5">Catégorie / goût</th>
                        <th scope="col" className="px-4 py-3.5">Prix</th>
                        <th scope="col" className="px-4 py-3.5">Remise</th>
                        <th scope="col" className="px-4 py-3.5">Médias</th>
                        <th scope="col" className="px-4 py-3.5">Statut</th>
                        <th scope="col" className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDE5D5]">
                      {visibleProducts.map((product) => {
                        const mainImage =
                          product.images.find((image) => image.is_main) || product.images[0];
                        const defaultVariant =
                          product.variants.find((variant) => variant.is_default) || product.variants[0];
                        const discounted =
                          Number(product.discount_percent || 0) > 0 && defaultVariant?.discounted_price != null;
                        const mediaCount = product.images.length + (product.video_url ? 1 : 0);
                        const statusLabel = !product.is_active
                          ? 'Masqué'
                          : product.is_available
                            ? 'En ligne'
                            : 'Indisponible';
                        return (
                          <tr key={product.id} className="transition hover:bg-[#FAF7F2]">
                            <td className="px-5 py-4">
                              <div className="flex items-center gap-3">
                                <div className="h-[54px] w-[58px] shrink-0 overflow-hidden rounded-xl bg-[#FAF7F2]">
                                  {mainImage ? (
                                    <img
                                      src={mediaUrl(mainImage.image_url)}
                                      alt={mainImage.alt_text || product.name}
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <span className="grid h-full place-items-center text-[#8C5F24]">
                                      <ImageIcon className="h-5 w-5" />
                                    </span>
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="max-w-[230px] truncate text-sm font-semibold text-[#123328]">
                                    {product.name}
                                  </p>
                                  <p className="mt-1 truncate text-[11px] text-[#929b93]">{product.slug}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-4">
                              <p className="text-xs font-medium text-[#48564b]">{categoryLabel(product.category)}</p>
                              <p className="mt-1 text-[11px] text-[#929b93]">{product.taste || 'Goût non renseigné'}</p>
                            </td>
                            <td className="px-4 py-4">
                              <p className="text-xs font-semibold text-[#123328]">
                                {discounted
                                  ? formatPrice(defaultVariant.discounted_price)
                                  : formatPrice(defaultVariant?.price)}
                              </p>
                              {discounted && (
                                <p className="mt-1 text-[10px] text-[#a2aaa3] line-through">
                                  {formatPrice(defaultVariant?.price)}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-4">
                              {Number(product.discount_percent || 0) > 0 ? (
                                <span className="rounded-lg bg-[#FAF7F2] px-2 py-1 text-[11px] font-semibold text-[#B84A27]">
                                  −{product.discount_percent}%
                                </span>
                              ) : (
                                <span className="text-xs text-[#a3aba4]">—</span>
                              )}
                            </td>
                            <td className="px-4 py-4">
                              <span className="inline-flex items-center gap-1.5 text-xs text-[#657268]">
                                <ImageIcon className="h-3.5 w-3.5 text-[#99a49a]" />
                                {mediaCount}
                              </span>
                            </td>
                            <td className="px-4 py-4">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                                  product.is_active && product.is_available
                                    ? 'bg-[#FAF7F2] text-[#123328]'
                                    : product.is_active
                                      ? 'bg-[#FAF7F2] text-[#8C5F24]'
                                      : 'bg-[#f0f1ef] text-[#7a837c]'
                                }`}
                              >
                                <span className={`h-1.5 w-1.5 rounded-full ${product.is_active && product.is_available ? 'bg-[#123328]' : product.is_active ? 'bg-[#C2934B]' : 'bg-[#a6ada7]'}`} />
                                {statusLabel}
                              </span>
                            </td>
                            <td className="px-5 py-4">
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => void editProduct(product.id)}
                                  className="rounded-lg border border-[#EDE5D5] px-3 py-2 text-[11px] font-semibold text-[#123328] transition hover:border-[#C2934B] hover:bg-[#FAF7F2] focus:outline-none focus:ring-2 focus:ring-[#C2934B]/20"
                                >
                                  Modifier
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void deleteProduct(product)}
                                  aria-label={`Supprimer ${product.name}`}
                                  className="grid h-8 w-8 place-items-center rounded-lg border border-[#FAF7F2] text-[#ad7469] transition hover:border-[#e6c6bf] hover:bg-[#FAF7F2] hover:text-[#a34438] focus:outline-none focus:ring-2 focus:ring-[#ad5448]/20"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="flex items-center justify-between border-t border-[#EDE5D5] px-5 py-3.5 text-[11px] text-[#8a948b]">
                  <span>{visibleProducts.length} produit{visibleProducts.length > 1 ? 's' : ''} affiché{visibleProducts.length > 1 ? 's' : ''}</span>
                  <span>Catalogue synchronisé</span>
                </div>
              </>
            ) : (
              <div className="flex min-h-[280px] flex-col items-center justify-center px-6 py-12 text-center">
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#FAF7F2] text-[#8C5F24]">
                  {products.length ? <Search className="h-6 w-6" /> : <Package className="h-6 w-6" />}
                </span>
                <h2 className="mt-4 text-base font-semibold text-[#123328]">
                  {products.length ? 'Aucun résultat pour cette recherche' : 'Votre catalogue est encore vide'}
                </h2>
                <p className="mt-1.5 max-w-sm text-xs leading-5 text-[#89948a]">
                  {products.length
                    ? 'Essayez un autre nom, une autre catégorie ou réinitialisez les filtres.'
                    : 'Ajoutez votre premier produit pour commencer à composer le menu.'}
                </p>
                {products.length ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setCategoryFilter('all');
                      setStatusFilter('all');
                    }}
                    className="mt-4 text-xs font-semibold text-[#123328] underline underline-offset-4"
                  >
                    Effacer les filtres
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={openNewProduct}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#123328] px-4 py-2.5 text-xs font-semibold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" /> Ajouter un produit
                  </button>
                )}
              </div>
            )}
          </section>
          <p className="mt-5 text-center text-[10px] text-[#a0a8a0]">
            YEMMA · L’authenticité marocaine, préparée avec soin.
          </p>
        </main>
      </div>

      {editLoading && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-[#123328]/35 backdrop-blur-sm" role="status">
          <div className="flex items-center gap-3 rounded-2xl bg-white px-5 py-4 text-sm font-medium text-[#123328] shadow-xl">
            <LoaderCircle className="h-5 w-5 animate-spin text-[#C2934B]" />
            Ouverture du produit…
          </div>
        </div>
      )}

      {formOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#123328]/45 backdrop-blur-[2px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving && !uploadingImages) resetForm();
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !saving && !uploadingImages) resetForm();
          }}
          tabIndex={-1}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-form-title"
            ref={dialogRef}
            tabIndex={-1}
            className="ml-auto flex h-full w-full max-w-[760px] flex-col overflow-hidden bg-[#FAF7F2] shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-[#EDE5D5] bg-white px-5 py-4 sm:px-8">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#849285]">
                  Catalogue / {editingId ? 'Modification' : 'Nouveau'}
                </p>
                <h2 id="product-form-title" className="mt-1 text-xl font-semibold tracking-tight text-[#123328]">
                  {editingId ? 'Modifier le produit' : 'Créer un produit'}
                </h2>
              </div>
              <button
                type="button"
                onClick={resetForm}
                disabled={saving || uploadingImages}
                aria-label="Fermer le formulaire"
                className="grid h-9 w-9 place-items-center rounded-xl border border-[#EDE5D5] text-[#707c72] hover:bg-[#FAF7F2] disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={submitProduct} className="flex min-h-0 flex-1 flex-col">
              <div className="flex-1 space-y-6 overflow-y-auto px-5 py-6 sm:px-8">
                {error && (
                  <div role="alert" className="flex gap-2 rounded-xl border border-[#f1caca] bg-[#fff4f2] p-3 text-xs leading-5 text-[#9b3b32]">
                    <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {error}
                  </div>
                )}

                <section className="rounded-2xl border border-[#EDE5D5] bg-white p-4 sm:p-5">
                  <div className="mb-4 flex items-center gap-2">
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#FAF7F2] text-[#8C5F24]">
                      <UtensilsCrossed className="h-4 w-4" />
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-[#123328]">Informations générales</h3>
                      <p className="text-[10px] text-[#97a097]">Les détails visibles sur la fiche produit.</p>
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="text-xs font-semibold text-[#566258]">
                      Nom du produit *
                      <input required maxLength={200} value={draft.name} onChange={(event) => updateDraft('name', event.target.value)} className={inputClass} placeholder="Ex. Pastilla royale" />
                    </label>
                    <label className="text-xs font-semibold text-[#566258]">
                      Catégorie *
                      <select required value={draft.category} onChange={(event) => updateDraft('category', event.target.value)} className={inputClass}>
                        {categoryOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    </label>
                    <label className="text-xs font-semibold text-[#566258] sm:col-span-2">
                      URL / slug <span className="font-normal text-[#9aa39b]">(facultatif, généré automatiquement si vide)</span>
                      <input value={draft.slug} onChange={(event) => updateDraft('slug', event.target.value)} className={inputClass} placeholder="pastilla-royale" />
                    </label>
                    <label className="text-xs font-semibold text-[#566258] sm:col-span-2">
                      Description *
                      <textarea required rows={3} value={draft.description} onChange={(event) => updateDraft('description', event.target.value)} className={`${inputClass} resize-y`} placeholder="Décrivez ce qui rend cette recette unique…" />
                    </label>
                    <label className="text-xs font-semibold text-[#566258]">
                      Goût / profil aromatique *
                      <input required value={draft.taste} onChange={(event) => updateDraft('taste', event.target.value)} className={inputClass} placeholder="Épicé, doux, salé…" />
                    </label>
                    <label className="text-xs font-semibold text-[#566258]">
                      Remise (%)
                      <input type="number" min="0" max="100" step="0.01" value={draft.discount_percent} onChange={(event) => updateDraft('discount_percent', event.target.value)} className={inputClass} />
                    </label>
                    <label className="text-xs font-semibold text-[#566258]">
                      Ingrédients
                      <textarea rows={2} value={draft.ingredients} onChange={(event) => updateDraft('ingredients', event.target.value)} className={`${inputClass} resize-y`} />
                    </label>
                    <label className="text-xs font-semibold text-[#566258]">
                      Allergènes
                      <textarea rows={2} value={draft.allergens} onChange={(event) => updateDraft('allergens', event.target.value)} className={`${inputClass} resize-y`} />
                    </label>
                    <label className="text-xs font-semibold text-[#566258] sm:col-span-2">
                      URL vidéo <span className="font-normal text-[#9aa39b]">(facultative)</span>
                      <input type="url" value={draft.video_url} onChange={(event) => updateDraft('video_url', event.target.value)} className={inputClass} placeholder="https://…" />
                    </label>
                    <label className="text-xs font-semibold text-[#566258]">
                      Délai de précommande (jours)
                      <input type="number" min="0" value={draft.preorder_delay_days} onChange={(event) => updateDraft('preorder_delay_days', event.target.value)} className={inputClass} />
                    </label>
                    <div className="flex flex-col justify-end gap-2 pb-1 text-xs text-[#59665b]">
                      <label className="flex items-center gap-2">
                        <input type="checkbox" checked={draft.is_active} onChange={(event) => updateDraft('is_active', event.target.checked)} className="h-4 w-4 accent-[#C2934B]" />
                        Produit actif sur le menu
                      </label>
                      <label className="flex items-center gap-2">
                        <input type="checkbox" checked={draft.is_available} onChange={(event) => updateDraft('is_available', event.target.checked)} className="h-4 w-4 accent-[#C2934B]" />
                        Disponible à la commande
                      </label>
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl border border-[#EDE5D5] bg-white p-4 sm:p-5">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#FAF7F2] text-[#B84A27]"><ImageIcon className="h-4 w-4" /></span>
                      <div>
                        <h3 className="text-sm font-semibold text-[#123328]">Galerie d’images</h3>
                        <p className="text-[10px] text-[#97a097]">Importez vos fichiers ou ajoutez une URL.</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#C2934B] px-3 py-2 text-[11px] font-semibold text-[#123328] transition hover:bg-[#FAF7F2] focus-within:ring-2 focus-within:ring-[#C2934B]/40 ${uploadingImages ? 'pointer-events-none opacity-60' : ''}`}>
                        {uploadingImages ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                        {uploadingImages ? 'Import en cours…' : 'Depuis mon PC'}
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                          multiple
                          disabled={uploadingImages}
                          onChange={handleImageUpload}
                          className="sr-only"
                          aria-label="Importer des images depuis mon ordinateur"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={uploadingImages}
                        onClick={() => updateDraft('images', [...draft.images, {
                          image_url: '', alt_text: draft.name, sort_order: draft.images.length, is_main: draft.images.length === 0,
                        }])}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#FAF7F2] px-3 py-2 text-[11px] font-semibold text-[#123328] hover:bg-[#FAF7F2] disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5" /> URL
                      </button>
                    </div>
                  </div>
                  {draft.images.length ? (
                    <div className="space-y-3">
                      {draft.images.map((image, index) => (
                        <div key={image.id ?? `new-${index}`} className="rounded-xl border border-[#EDE5D5] bg-[#FAF7F2] p-3">
                          <div className="flex gap-3">
                            <div className="h-[68px] w-[76px] shrink-0 overflow-hidden rounded-lg bg-[#FAF7F2]">
                              {image.image_url ? (
                                <img src={mediaUrl(image.image_url)} alt="" className="h-full w-full object-cover" />
                              ) : <span className="grid h-full place-items-center text-[#9aa79a]"><ImageIcon className="h-5 w-5" /></span>}
                            </div>
                            <div className="min-w-0 flex-1 space-y-2">
                              <label className="block text-[10px] font-semibold text-[#778278]">
                                Adresse de l’image *
                                <input required value={image.image_url} onChange={(event) => updateDraft('images', draft.images.map((item, current) => current === index ? { ...item, image_url: event.target.value } : item))} className="mt-1 w-full rounded-lg border border-[#EDE5D5] bg-white px-2.5 py-2 text-xs font-normal outline-none focus:border-[#C2934B]" placeholder="https://… ou /media/…" />
                              </label>
                              <label className="block text-[10px] font-semibold text-[#778278]">
                                Texte alternatif
                                <input value={image.alt_text} onChange={(event) => updateDraft('images', draft.images.map((item, current) => current === index ? { ...item, alt_text: event.target.value } : item))} className="mt-1 w-full rounded-lg border border-[#EDE5D5] bg-white px-2.5 py-2 text-xs font-normal outline-none focus:border-[#C2934B]" placeholder="Description de l’image" />
                              </label>
                            </div>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EDE5D5] pt-2.5">
                            <label className="flex items-center gap-2 text-[11px] font-medium text-[#58675a]">
                              <input type="radio" name="main-image" checked={image.is_main} onChange={() => updateDraft('images', draft.images.map((item, current) => ({ ...item, is_main: current === index })))} className="h-3.5 w-3.5 accent-[#C2934B]" />
                              Image principale
                            </label>
                            <div className="flex items-center gap-1">
                              <button type="button" aria-label="Déplacer l’image vers le haut" disabled={index === 0} onClick={() => updateDraft('images', moveItem(draft.images, index, -1))} className="grid h-7 w-7 place-items-center rounded-md text-[#718074] hover:bg-[#FAF7F2] disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
                              <button type="button" aria-label="Déplacer l’image vers le bas" disabled={index === draft.images.length - 1} onClick={() => updateDraft('images', moveItem(draft.images, index, 1))} className="grid h-7 w-7 place-items-center rounded-md text-[#718074] hover:bg-[#FAF7F2] disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
                              <button type="button" onClick={() => {
                                const remaining = draft.images.filter((_, current) => current !== index);
                                if (image.is_main && remaining.length) remaining[0].is_main = true;
                                updateDraft('images', remaining);
                              }} className="grid h-7 w-7 place-items-center rounded-md text-[#b16e63] hover:bg-[#FAF7F2]" aria-label="Retirer cette image"><Trash2 className="h-3.5 w-3.5" /></button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <button type="button" onClick={() => updateDraft('images', [{ image_url: '', alt_text: draft.name, sort_order: 0, is_main: true }])} className="flex min-h-24 w-full flex-col items-center justify-center rounded-xl border border-dashed border-[#EDE5D5] bg-[#FAF7F2] text-xs text-[#778778] hover:bg-[#FAF7F2]">
                      <Plus className="mb-1 h-4 w-4" /> Ajouter une première image
                    </button>
                  )}
                  {imageUploadNotice && <p role="status" className="mt-2 text-[11px] font-medium text-[#123328]">{imageUploadNotice}</p>}
                  <p className="mt-2 text-[10px] leading-4 text-[#9aa39b]">JPG, PNG ou WEBP, 10 Mo maximum par fichier. Une image principale est obligatoire.</p>
                </section>

                <section className="rounded-2xl border border-[#EDE5D5] bg-white p-4 sm:p-5">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#FAF7F2] text-[#8C5F24]"><Package className="h-4 w-4" /></span>
                      <div>
                        <h3 className="text-sm font-semibold text-[#123328]">Variantes & tarifs</h3>
                        <p className="text-[10px] text-[#97a097]">Définissez formats, disponibilité et prix.</p>
                      </div>
                    </div>
                    <button type="button" onClick={() => updateDraft('variants', [...draft.variants, {
                      name: '', price: '', unit: 'piece', is_available: true, is_default: false,
                      sort_order: draft.variants.length, stock_quantity: '0', track_stock: false,
                    }])} className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#FAF7F2] px-3 py-2 text-[11px] font-semibold text-[#123328] hover:bg-[#FAF7F2]">
                      <Plus className="h-3.5 w-3.5" /> Ajouter
                    </button>
                  </div>
                  <div className="space-y-3">
                    {draft.variants.map((variant, index) => (
                      <div key={variant.id ?? `new-${index}`} className="rounded-xl border border-[#EDE5D5] bg-[#FAF7F2] p-3.5">
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#98a197]">Variante {index + 1}</span>
                          {draft.variants.length > 1 && <button type="button" onClick={() => {
                            const remaining = draft.variants.filter((_, current) => current !== index);
                            if (!remaining.some((item) => item.is_default)) remaining[0].is_default = true;
                            updateDraft('variants', remaining.map((item, current) => ({ ...item, sort_order: current })));
                          }} className="inline-flex items-center gap-1 text-[10px] font-medium text-[#b16e63] hover:text-[#953f35]"><Trash2 className="h-3 w-3" /> Retirer</button>}
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="text-[10px] font-semibold text-[#778278]">
                            Nom *
                            <input required value={variant.name} onChange={(event) => setVariant(index, { name: event.target.value })} className="mt-1 w-full rounded-lg border border-[#EDE5D5] bg-white px-3 py-2.5 text-xs font-normal outline-none focus:border-[#C2934B]" placeholder="Ex. Portion individuelle" />
                          </label>
                          <label className="text-[10px] font-semibold text-[#778278]">
                            Prix (TND) *
                            <input required type="number" min="0" step="0.001" value={variant.price} onChange={(event) => setVariant(index, { price: event.target.value })} className="mt-1 w-full rounded-lg border border-[#EDE5D5] bg-white px-3 py-2.5 text-xs font-normal outline-none focus:border-[#C2934B]" placeholder="0.000" />
                          </label>
                          <label className="text-[10px] font-semibold text-[#778278]">
                            Unité *
                            <select required value={variant.unit} onChange={(event) => setVariant(index, { unit: event.target.value })} className="mt-1 w-full rounded-lg border border-[#EDE5D5] bg-white px-3 py-2.5 text-xs font-normal outline-none focus:border-[#C2934B]">
                              {!unitOptions.some((unit) => unit.value === variant.unit) && <option value={variant.unit}>{variant.unit} (ancienne unité)</option>}
                              {unitOptions.map((unit) => <option key={unit.value} value={unit.value}>{unit.label}</option>)}
                            </select>
                          </label>
                          <label className="text-[10px] font-semibold text-[#778278]">
                            Quantité en stock
                            <input type="number" min="0" value={variant.stock_quantity} onChange={(event) => setVariant(index, { stock_quantity: event.target.value })} className="mt-1 w-full rounded-lg border border-[#EDE5D5] bg-white px-3 py-2.5 text-xs font-normal outline-none focus:border-[#C2934B]" />
                          </label>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 border-t border-[#EDE5D5] pt-3">
                          <label className="flex items-center gap-2 text-[10px] font-medium text-[#58675a]">
                            <input type="radio" name="default-variant" checked={variant.is_default} onChange={() => setVariant(index, { is_default: true })} className="h-3.5 w-3.5 accent-[#C2934B]" />
                            Variante par défaut
                          </label>
                          <label className="flex items-center gap-2 text-[10px] font-medium text-[#58675a]">
                            <input type="checkbox" checked={variant.is_available} onChange={(event) => setVariant(index, { is_available: event.target.checked })} className="h-3.5 w-3.5 accent-[#C2934B]" />
                            Disponible
                          </label>
                          <label className="flex items-center gap-2 text-[10px] font-medium text-[#58675a]">
                            <input type="checkbox" checked={variant.track_stock} onChange={(event) => setVariant(index, { track_stock: event.target.checked })} className="h-3.5 w-3.5 accent-[#C2934B]" />
                            Suivre le stock
                          </label>
                        </div>
                        {variant.track_stock && (
                          <p className="mt-2 text-[10px] text-[#89948a]">
                            {Number(variant.stock_quantity) > 0 ? 'Stock disponible' : 'Stock épuisé — les commandes seront bloquées'}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-[#EDE5D5] bg-white px-5 py-4 sm:px-8">
                <button type="button" onClick={resetForm} disabled={saving || uploadingImages} className="rounded-lg px-4 py-2.5 text-xs font-semibold text-[#6f7a70] hover:bg-[#FAF7F2] disabled:opacity-50">
                  Annuler
                </button>
                <button type="submit" disabled={saving || uploadingImages} className="inline-flex min-w-[150px] items-center justify-center gap-2 rounded-xl bg-[#123328] px-5 py-3 text-xs font-semibold text-white transition hover:bg-[#123328] disabled:cursor-wait disabled:opacity-65">
                  {saving || uploadingImages ? <><LoaderCircle className="h-4 w-4 animate-spin" /> {uploadingImages ? 'Import des images…' : 'Enregistrement…'}</> : <><Check className="h-4 w-4" /> {editingId ? 'Enregistrer' : 'Créer le produit'}</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
