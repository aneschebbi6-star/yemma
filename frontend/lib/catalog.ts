import type { Category, Product, ProductVariant } from '@/types';
import { API_URL } from './api';

type DecimalValue = string | number;
type ApiVariant = Omit<ProductVariant, 'price' | 'discounted_price'> & {
  price: DecimalValue;
  discounted_price: DecimalValue;
};
type ApiProduct = Omit<Product, 'discount_percent' | 'variants'> & {
  discount_percent: DecimalValue;
  variants: ApiVariant[];
};

function toProduct(product: ApiProduct): Product {
  return {
    ...product,
    discount_percent: Number(product.discount_percent),
    variants: product.variants.map((variant) => ({
      ...variant,
      price: Number(variant.price),
      discounted_price: Number(variant.discounted_price),
    })),
  };
}

async function fetchCatalog<T>(path: string, signal?: AbortSignal, allowNotFound = false, display = false): Promise<T | null> {
  const base = display && typeof window !== 'undefined' ? '/api/public-catalog' : `${API_URL}/catalog`;
  for (const timeout of [30_000, 12_000]) {
    const deadline = AbortSignal.timeout(timeout);
    const requestSignal = signal ? AbortSignal.any([signal, deadline]) : deadline;
    try {
      const response = await fetch(`${base}/${path}`, {
        signal: requestSignal,
        cache: display ? 'default' : 'no-store',
      });
      if (allowNotFound && response.status === 404) return null;
      if (response.ok) return await response.json();
      if (![502, 503, 504].includes(response.status)) break;
    } catch (error) {
      signal?.throwIfAborted();
      if (!deadline.aborted && !(error instanceof TypeError)) break;
    }
  }
  throw new Error('Impossible de charger le catalogue.');
}

export async function fetchProducts(signal?: AbortSignal): Promise<Product[]> {
  const products = await fetchCatalog<ApiProduct[]>('products', signal);
  return products!.map(toProduct);
}

export async function fetchDisplayProducts(signal?: AbortSignal): Promise<Product[]> {
  return (await fetchCatalog<ApiProduct[]>('products', signal, false, true))!.map(toProduct);
}

export async function fetchProduct(slug: string, signal?: AbortSignal): Promise<Product | null> {
  const product = await fetchCatalog<ApiProduct>(`products/${encodeURIComponent(slug)}`, signal, true, true);
  return product && toProduct(product);
}

export async function fetchCategories(signal?: AbortSignal): Promise<Category[]> {
  return (await fetchCatalog<Category[]>('categories', signal, false, true))!;
}

export function hasPriceToConfirm(product: Product): boolean {
  return product.variants.some((variant) => variant.price_to_confirm);
}

export const SIGNATURE_SLUGS = ['msemen', 'tajine-agneau-pruneaux-abricots', 'briouates-poulet-amandes'];

export function getSignatureProducts(products: Product[]): Product[] {
  return SIGNATURE_SLUGS.map((slug) => products.find((product) => product.slug === slug)).filter(
    (product): product is Product => product !== undefined,
  );
}

export function mainProductImage(product: Product): string | undefined {
  return product.images.find((image) => image.is_main && image.image_url)?.image_url
    || product.images.find((image) => image.image_url)?.image_url || undefined;
}

export function variantLabel(variant: ProductVariant): string {
  return variant.filling ? `${variant.filling} · ${variant.name}` : variant.name;
}

export function variantQuantityLimit(variant: ProductVariant): number {
  if (!variant.is_available || variant.in_stock === false) return 0;
  return variant.track_stock ? Math.min(100, variant.stock_quantity ?? 0) : 100;
}
