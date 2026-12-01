import { API_ORIGIN } from '@/lib/api';

export function resolveMediaUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  return url.startsWith('/media/') ? `${API_ORIGIN}${url}` : url;
}
