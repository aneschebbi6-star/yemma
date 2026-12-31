'use client';

import Link from 'next/link';
import { Bell, ExternalLink, LoaderCircle, LogOut, Menu, PanelLeftClose, Search, ShieldCheck, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import {
  createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode,
} from 'react';
import AdminNavigation, { ADMIN_NAV_ITEMS } from './AdminNavigation';
import YemmaLogo from './YemmaLogo';
import { ADMIN_SESSION_EVENT, adminFetch, endAdminSession } from '@/lib/admin-api';

type Counts = { commandes: number; demandes: number };

const RefreshCountsContext = createContext<() => Promise<void>>(async () => {});

export function useRefreshAdminCounts() {
  return useContext(RefreshCountsContext);
}

function OrderSearch() {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
        event.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);

  return (
    <form action="/admin/commandes" role="search" className="flex min-h-11 w-full max-w-sm items-center gap-2 rounded-xl border border-[#E5E6DF] bg-[#FAFBF9] px-3 text-[#536057] focus-within:ring-2 focus-within:ring-yemma-gold">
      <Search aria-hidden size={16} className="shrink-0" />
      <input ref={input} name="order" type="search" required aria-label="Rechercher une commande par numéro ou par client"
        placeholder="Rechercher…" className="min-w-0 flex-1 bg-transparent py-2 text-xs outline-none placeholder:text-[#68736C] sm:text-sm" />
      <kbd className="hidden rounded border bg-white px-1.5 py-1 font-sans text-[11px] md:block">Ctrl K</kbd>
    </form>
  );
}

export function AdminMenuProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const current = ADMIN_NAV_ITEMS.find(({ page }) => pathname === `/admin/${page}`);
  const [ready, setReady] = useState(false);
  const [compact, setCompact] = useState(false);
  const [animate, setAnimate] = useState(false);
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [overlayPath, setOverlayPath] = useState<string | null>(null);
  const [counts, setCounts] = useState<Counts | null>(null);
  const loggingOut = useRef(false);
  const [logoutPending, setLogoutPending] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [sessionEnded, setSessionEnded] = useState(false);
  const [sessionCheck, setSessionCheck] = useState<'ready' | 'checking' | 'unavailable'>('ready');
  const checkingSession = useRef(false);
  const request = useRef<AbortController | null>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const desktopPanel = useRef<HTMLElement>(null);
  const open = compact ? overlayPath !== null && overlayPath === pathname : desktopOpen;

  useLayoutEffect(() => {
    const query = window.matchMedia('(max-width: 1023px)');
    const syncSize = () => {
      setCompact(query.matches);
      setOverlayPath(null);
    };
    syncSize();
    try {
      setDesktopOpen(localStorage.getItem('yemma.admin.menu.desktop') !== 'false');
    } catch {
      // The default remains available when browser storage is disabled.
    }
    setReady(true);
    query.addEventListener('change', syncSize);
    return () => query.removeEventListener('change', syncSize);
  }, []);

  useLayoutEffect(() => {
    setOverlayPath(null);
  }, [pathname]);

  useLayoutEffect(() => {
    const panel = dialog.current;
    if (!compact || !open || !panel) return;
    panel.showModal();
    return () => {
      panel.close();
      toggle.current?.focus({ preventScroll: true });
    };
  }, [compact, open]);

  useLayoutEffect(() => {
    desktopPanel.current?.toggleAttribute('inert', !open);
  }, [compact, open, pathname]);

  const refreshCounts = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await adminFetch('/api/v1/admin/dashboard', {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('Indicateurs indisponibles');
      const stats = await response.json();
      if (!controller.signal.aborted) {
        setCounts({
          commandes: stats.orders_pending,
          demandes: stats.quote_requests_new + stats.contact_requests_new,
        });
      }
    } catch {
      if (!controller.signal.aborted) setCounts(null);
    }
  }, []);

  const inWorkspace = Boolean(current);
  useEffect(() => {
    if (inWorkspace) void refreshCounts();
    return () => request.current?.abort();
  }, [inWorkspace, refreshCounts]);

  const verifySession = useCallback(async () => {
    if (checkingSession.current) return;
    checkingSession.current = true;
    setOverlayPath(null);
    setSessionCheck('checking');
    try {
      const response = await adminFetch('/api/v1/admin/auth/me', { signal: AbortSignal.timeout(8000) });
      if (response.ok) setSessionCheck('ready');
      else if (response.status !== 401) setSessionCheck('unavailable');
    } catch {
      setSessionCheck('unavailable');
    } finally {
      checkingSession.current = false;
    }
  }, []);

  useEffect(() => {
    if (!inWorkspace) return;
    function onVisible() {
      if (document.visibilityState === 'visible') void verifySession();
    }
    function onStorage(event: StorageEvent) {
      if (event.key === ADMIN_SESSION_EVENT && event.newValue) endAdminSession('logout');
    }
    function onEnded() {
      request.current?.abort();
      setCounts(null);
      setOverlayPath(null);
      setSessionEnded(true);
    }
    window.addEventListener('focus', onVisible);
    window.addEventListener('storage', onStorage);
    window.addEventListener(ADMIN_SESSION_EVENT, onEnded);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(ADMIN_SESSION_EVENT, onEnded);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [inWorkspace, verifySession]);

  if (!current) return <>{children}</>;
  if (sessionEnded) return null;
  function changeMenu(value: boolean) {
    if (compact) {
      setOverlayPath(value ? pathname : null);
      return;
    }
    setAnimate(true);
    setDesktopOpen(value);
    try {
      localStorage.setItem('yemma.admin.menu.desktop', String(value));
    } catch {
      // The menu remains usable without persistent storage.
    }
    if (!value) toggle.current?.focus({ preventScroll: true });
    else if (toggle.current === document.activeElement) {
      requestAnimationFrame(() => desktopPanel.current?.querySelector<HTMLElement>('[aria-current="page"]')?.focus());
    }
  }

  async function logout() {
    if (loggingOut.current) return;
    loggingOut.current = true;
    setLogoutPending(true);
    setLogoutError('');
    try {
      const response = await adminFetch('/api/v1/admin/auth/logout', {
        method: 'POST', signal: AbortSignal.timeout(8000),
      });
      if (response.status === 204 || response.status === 401) {
        endAdminSession('logout', true);
      } else if (response.status === 403) {
        setLogoutError('La vérification de sécurité a échoué. Rechargez la page puis réessayez.');
      } else {
        throw new Error('Déconnexion incertaine');
      }
    } catch {
      setLogoutError('La déconnexion n’a pas pu être confirmée.');
    } finally {
      loggingOut.current = false;
      setLogoutPending(false);
    }
  }

  const sidebar = (
    <>
      <Link href="/admin/dashboard" onClick={() => { if (compact) changeMenu(false); }} aria-label="Accueil Yemma" className="flex justify-center rounded-xl p-2 focus-visible:ring-2">
        <YemmaLogo className="h-20 w-auto" variant="light" />
      </Link>
      <AdminNavigation current={current.page} counts={counts} />
      <div className="mt-auto pt-6">
        <button type="button" onClick={logout} disabled={logoutPending} aria-busy={logoutPending} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm text-white/80 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-[#C2934B]">
          {logoutPending ? <LoaderCircle aria-hidden="true" className="size-[18px] shrink-0 animate-spin motion-reduce:animate-none" /> : <LogOut aria-hidden="true" className="size-[18px] shrink-0" />}
          {logoutPending ? 'Déconnexion en cours…' : 'Déconnexion'}
        </button>
        <div className={logoutError ? 'mt-2 rounded-xl bg-white/10 p-3 text-sm text-white' : 'sr-only'}>
          <p role="alert">{logoutError}</p>
          {logoutError && (
            <button type="button" onClick={logout} className="mt-1 min-h-11 rounded-md font-semibold underline focus-visible:ring-2 focus-visible:ring-[#C2934B]">
              Réessayer
            </button>
          )}
        </div>
      </div>
    </>
  );

  const panelClass = 'admin-panel flex flex-col overflow-y-auto bg-[#123328] px-5 py-6 text-white';
  return (
    <RefreshCountsContext.Provider value={refreshCounts}>
      {sessionCheck !== 'ready' && (
        <main className="grid min-h-screen place-items-center bg-[#FAF7F2] p-4 text-[#123328]">
          <section className="w-full max-w-sm space-y-4 rounded-2xl border border-[#EDE5D5] bg-white p-6 shadow-sm">
            <div className="grid size-11 place-items-center rounded-xl bg-[#FAF7F2]">
              {sessionCheck === 'checking' ? <LoaderCircle aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" /> : <ShieldCheck aria-hidden="true" className="size-5" />}
            </div>
            <h1 className="text-xl font-semibold">Session administrateur</h1>
            <p role="status" className="text-sm text-[#536057]">
              {sessionCheck === 'checking' ? 'Vérification de la session…' : 'Impossible de vérifier votre session. Vérifiez votre connexion et réessayez.'}
            </p>
            {sessionCheck === 'unavailable' && (
              <button type="button" onClick={() => void verifySession()} className="min-h-11 rounded-xl bg-[#123328] px-5 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#123328]">
                Réessayer
              </button>
            )}
          </section>
        </main>
      )}
      <div style={sessionCheck === 'ready' ? undefined : { display: 'none' }} className="admin-shell min-h-screen bg-[#FAF7F2]" data-ready={ready} data-open={open} data-animate={animate}>
        {compact ? (
          <dialog
            ref={dialog}
            id="admin-menu"
            aria-label="Menu administration"
            className={panelClass}
            onCancel={(event) => {
              event.preventDefault();
              changeMenu(false);
            }}
            onClick={(event) => {
              const target = event.target;
              if (target instanceof Element && target.closest('a')) changeMenu(false);
              if (target === event.currentTarget && event.clientX >= event.currentTarget.getBoundingClientRect().right) {
                changeMenu(false);
              }
            }}
          >
            <button type="button" onClick={() => changeMenu(false)} aria-label="Fermer le menu" className="mb-2 grid size-11 place-items-center self-end rounded-lg hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-[#C2934B]">
              <X aria-hidden="true" size={22} />
            </button>
            {sidebar}
          </dialog>
        ) : (
          <aside
            ref={desktopPanel}
            id="admin-menu"
            aria-label="Menu administration"
            aria-hidden={!open}
            className={panelClass}
            onKeyDown={(event) => {
              if (event.key === 'Escape') changeMenu(false);
            }}
          >
            {sidebar}
          </aside>
        )}
        <div className="admin-workspace min-w-0">
          <header className="sticky top-0 z-20 border-b border-[#EDE5D5] bg-white/95 backdrop-blur-md">
            <div className="admin-toolbar mx-auto flex min-h-14 max-w-[1500px] items-center gap-1 px-4 sm:gap-3 sm:px-7 lg:px-10">
              <button
                ref={toggle}
                type="button"
                aria-controls="admin-menu"
                aria-expanded={open}
                aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
                onClick={() => changeMenu(!open)}
                className="grid size-11 shrink-0 place-items-center rounded-xl text-[#123328] hover:bg-[#FAF7F2] focus-visible:ring-2 focus-visible:ring-[#C2934B]"
              >
                {open ? <PanelLeftClose aria-hidden="true" size={21} /> : <Menu aria-hidden="true" size={22} />}
              </button>
              <div className="min-w-0 flex-1 leading-tight">
                {current.page === 'dashboard' ? <OrderSearch /> : <p className="text-xs font-medium text-[#536057]">Administration Yemma</p>}
              </div>
              {current.page === 'dashboard' && (
                <Link href="/admin/demandes" aria-label={counts ? `Devis et messages, ${counts.demandes} à traiter` : 'Devis et messages'}
                  className="relative grid size-11 shrink-0 place-items-center rounded-lg text-yemma-green hover:bg-yemma-ivory focus-visible:ring-2 focus-visible:ring-yemma-gold">
                  <Bell aria-hidden size={19} />
                  {Boolean(counts?.demandes) && <span className="absolute right-3 top-2.5 size-2 rounded-full bg-yemma-terracotta ring-2 ring-white" />}
                </Link>
              )}
              <Link href="/" target="_blank" rel="noopener noreferrer" aria-label="Voir le site (nouvel onglet)" className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-lg px-2.5 text-sm font-medium text-[#123328] hover:bg-[#FAF7F2] focus-visible:ring-2 focus-visible:ring-[#C2934B]">
                <span className="hidden sm:inline">Voir le site</span>
                <ExternalLink aria-hidden="true" size={16} />
              </Link>
            </div>
          </header>
          {children}
        </div>
      </div>
    </RefreshCountsContext.Provider>
  );
}
