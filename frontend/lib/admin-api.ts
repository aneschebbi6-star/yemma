import { adminLoginUrl } from './admin-destination';

export const ADMIN_SESSION_EVENT = 'yemma:admin-session-ended';
let redirecting = false;
let sessionVerification: Promise<boolean> | undefined;

function sessionIsExpired() {
  sessionVerification ??= fetch('/api/v1/admin/auth/me', {
    credentials: 'same-origin',
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  }).then(response => response.status === 401, () => false).finally(() => {
    sessionVerification = undefined;
  });
  return sessionVerification;
}

export function endAdminSession(reason: 'expired' | 'logout', broadcast = false) {
  if (redirecting || window.location.pathname === '/admin/connexion') return;
  redirecting = true;
  window.dispatchEvent(new Event(ADMIN_SESSION_EVENT));
  if (broadcast) {
    try { localStorage.setItem(ADMIN_SESSION_EVENT, crypto.randomUUID()); } catch { /* Storage may be disabled. */ }
  }
  window.location.replace(reason === 'logout' ? '/' :
    adminLoginUrl(window.location.pathname + window.location.search, 'expired'));
}

export async function adminFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const method = init.method?.toUpperCase() ?? 'GET';
  const login = url === '/api/v1/admin/auth/login';
  const logout = url === '/api/v1/admin/auth/logout';
  if (!login && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = document.cookie.split('; ').find((value) => value.startsWith('yemma_admin_csrf='));
    if (csrf) headers.set('X-Yemma-CSRF', csrf.slice('yemma_admin_csrf='.length));
  }
  const response = await fetch(url, { ...init, headers, credentials: 'same-origin', cache: 'no-store' });
  if (response.status === 401 && !login && !logout && !redirecting) {
    if (url === '/api/v1/admin/auth/me' || await sessionIsExpired()) endAdminSession('expired');
  }
  return response;
}
