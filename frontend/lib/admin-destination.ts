const DEFAULT_ADMIN = '/admin/dashboard';
const ADMIN_PAGES = new Set(['/admin/dashboard', '/admin/produits', '/admin/commandes', '/admin/demandes', '/admin/livraison', '/admin/comptabilite']);

export function adminDestination(value: string | null): string {
  if (!value || value.length > 2048 || /[\\\u0000-\u0020]/.test(value)) return DEFAULT_ADMIN;
  const [path] = value.split('?');
  return ADMIN_PAGES.has(path) ? value : DEFAULT_ADMIN;
}

export function adminLoginUrl(destination: string, reason?: 'expired' | 'required'): string {
  const query = new URLSearchParams({ next: adminDestination(destination) });
  if (reason) query.set('reason', reason);
  return '/admin/connexion?' + query;
}
