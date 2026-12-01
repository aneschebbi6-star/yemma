const mediaOrigin = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1')
  .replace(/\/api\/v1\/?$/, '')
  .replace(/\/$/, '');

export function resolveMediaUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  return url.startsWith('/media/') ? `${mediaOrigin}${url}` : url;
}
