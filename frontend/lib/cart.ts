import { CartItem } from '@/types';
import { fetchProducts, mainProductImage, variantLabel, variantQuantityLimit } from './catalog';
import { resolveMediaUrl } from './media';

const CART_KEY = 'yemma_cart_v1';

export function getCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CART_KEY);
    const items: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(items)) return [];
    return items.filter((item): item is CartItem => Boolean(
      item && typeof item.variantId === 'string' && Number.isSafeInteger(item.quantity) && item.quantity > 0
      && typeof item.unitPrice === 'number' && Number.isFinite(item.unitPrice),
    ));
  } catch {
    return [];
  }
}

export function saveCart(items: CartItem[]): boolean {
  if (typeof window === 'undefined') return false;
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event('cart_updated'));
    return true;
  } catch (e) {
    console.error('Erreur sauvegarde panier', e);
    return false;
  }
}

export function addToCart(item: CartItem): boolean {
  const current = getCart();
  const existingIndex = current.findIndex((i) => i.variantId === item.variantId);
  const quantity = item.quantity + (current[existingIndex]?.quantity ?? 0);
  if (quantity > (item.maxQuantity ?? 100)) return false;
  if (existingIndex > -1) current[existingIndex] = { ...item, quantity };
  else current.push(item);
  return saveCart(current);
}

export function updateCartQuantity(variantId: string, quantity: number): void {
  let current = getCart();
  if (quantity <= 0) {
    current = current.filter((i) => i.variantId !== variantId);
  } else {
    const target = current.find((i) => i.variantId === variantId);
    if (target && quantity <= (target.maxQuantity ?? 100)) target.quantity = quantity;
  }
  saveCart(current);
}

export function clearCart(): void {
  saveCart([]);
}

export function calculateCartSubtotal(items: CartItem[]): number {
  return items.reduce((acc, curr) => acc + Math.round(curr.unitPrice * 1000) * curr.quantity, 0) / 1000;
}

export async function refreshCart(signal?: AbortSignal) {
  if (!getCart().length) return { items: [], notice: '', reviewRequired: false };
  const products = await fetchProducts(signal);
  signal?.throwIfAborted();

  const variants = products.flatMap((product) => product.variants.map((variant) => ({ product, variant })));
  const byId = new Map(variants.map((entry) => [entry.variant.public_id, entry]));
  const byLegacyId = new Map(variants.filter(({ variant }) => variant.legacy_cart_id).map(
    (entry) => [entry.variant.legacy_cart_id, entry],
  ));
  const current = getCart();
  const refreshed = new Map<string, CartItem>();
  let removed = false;
  let adjusted = false;
  let priceChanged = false;

  for (const item of current) {
    const entry = byId.get(item.variantId) ?? byLegacyId.get(item.variantId);
    if (!entry || !entry.product.is_available || variantQuantityLimit(entry.variant) === 0) {
      removed = true;
      continue;
    }
    const { product, variant } = entry;
    const existing = refreshed.get(variant.public_id);
    const maxQuantity = variantQuantityLimit(variant);
    const requested = item.quantity + (existing?.quantity ?? 0);
    const unitPrice = variant.discounted_price ?? variant.price;
    adjusted ||= requested > maxQuantity;
    priceChanged ||= item.unitPrice !== unitPrice;
    refreshed.set(variant.public_id, {
      variantId: variant.public_id,
      productSlug: product.slug,
      productName: product.name,
      variantName: variantLabel(variant),
      unit: variant.unit,
      unitPrice,
      quantity: Math.min(requested, maxQuantity),
      imageUrl: resolveMediaUrl(mainProductImage(product)),
      maxQuantity,
    });
  }

  const items = Array.from(refreshed.values());
  if (JSON.stringify(items) !== JSON.stringify(current)) saveCart(items);
  const notice = [
    removed ? 'Les formats introuvables ou indisponibles ont été retirés.' : '',
    adjusted ? 'Les quantités ont été ajustées selon le stock disponible.' : '',
    priceChanged ? 'Les prix ont été actualisés.' : '',
  ].filter(Boolean).join(' ');
  return { items, notice, reviewRequired: removed || adjusted || priceChanged };
}
