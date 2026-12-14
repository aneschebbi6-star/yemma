import { API_ORIGIN } from './api';

export const PRODUCT_IMAGE_PLACEHOLDER = '/images/hero-festin-marocain.webp';

export function resolveMediaUrl(url: string | null | undefined): string | undefined {
  return url?.startsWith('/media/') ? `${API_ORIGIN}${url}` : url || undefined;
}

export function resolveProductImageUrl(url: string | null | undefined): string {
  return resolveMediaUrl(url) ?? PRODUCT_IMAGE_PLACEHOLDER;
}
