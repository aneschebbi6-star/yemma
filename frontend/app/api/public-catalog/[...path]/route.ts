import { NextResponse } from 'next/server';

export async function GET(_request: Request, { params }: { params: { path: string[] } }) {
  const [resource, slug] = params.path;
  const list = params.path.length === 1 && (resource === 'products' || resource === 'categories');
  const detail = params.path.length === 2 && resource === 'products' && /^[a-z0-9-]{1,200}$/i.test(slug);
  if (!list && !detail) return NextResponse.json({ detail: 'Introuvable.' }, { status: 404 });

  try {
    const origin = new URL(process.env.ADMIN_API_ORIGIN || process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000').origin;
    const path = params.path.map(encodeURIComponent).join('/');
    const upstream = await fetch(`${origin}/api/v1/catalog/${path}`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(25_000),
    });
    if (detail && upstream.status === 404) {
      return NextResponse.json({ detail: 'Produit introuvable.' }, { status: 404 });
    }
    if (upstream.ok) {
      return NextResponse.json(await upstream.json(), {
        headers: { 'Vercel-CDN-Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' },
      });
    }
  } catch {
    // Keep an unavailable backend distinct from an empty catalogue.
  }
  return NextResponse.json({ detail: 'Catalogue temporairement indisponible.' }, {
    status: 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
