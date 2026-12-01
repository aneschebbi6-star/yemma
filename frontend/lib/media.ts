import { API_ORIGIN } from '@/lib/api';

export const PRODUCT_IMAGE_PLACEHOLDER = '/images/hero-festin-marocain.png';

export function resolveMediaUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  return url.startsWith('/media/') ? `${API_ORIGIN}${url}` : url;
}

export function resolveProductImageUrl(url: string | null | undefined): string {
  return resolveMediaUrl(url) ?? PRODUCT_IMAGE_PLACEHOLDER;
}
