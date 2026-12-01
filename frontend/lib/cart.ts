import { CartItem } from '@/types';

const CART_KEY = 'yemma_cart_v1';

export function getCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CART_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveCart(items: CartItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event('cart_updated'));
  } catch (e) {
    console.error('Erreur sauvegarde panier', e);
  }
}

export function addToCart(item: CartItem): void {
  const current = getCart();
  const existingIndex = current.findIndex((i) => i.variantId === item.variantId);
  if (existingIndex > -1) {
    current[existingIndex].quantity += item.quantity;
  } else {
    current.push(item);
  }
  saveCart(current);
}

export function updateCartQuantity(variantId: string, quantity: number): void {
  let current = getCart();
  if (quantity <= 0) {
    current = current.filter((i) => i.variantId !== variantId);
  } else {
    const target = current.find((i) => i.variantId === variantId);
    if (target) target.quantity = quantity;
  }
  saveCart(current);
}

export function clearCart(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(CART_KEY);
  window.dispatchEvent(new Event('cart_updated'));
}

export function calculateCartSubtotal(items: CartItem[]): number {
  return items.reduce((acc, curr) => acc + curr.unitPrice * curr.quantity, 0);
}
