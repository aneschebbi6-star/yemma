export const PRODUCT_IMAGE_PLACEHOLDER = '/images/hero-festin-marocain.png';

export function resolveMediaUrl(url: string | null | undefined): string | undefined {
  return url || undefined;
}

export function resolveProductImageUrl(url: string | null | undefined): string {
  return resolveMediaUrl(url) ?? PRODUCT_IMAGE_PLACEHOLDER;
}
