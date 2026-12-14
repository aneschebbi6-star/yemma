'use client';

import { useEffect, useState } from 'react';

const cache = new Map<string, { data: unknown; at: number }>();
const requests = new Map<string, { controller: AbortController; promise: Promise<unknown>; users: number }>();
const freshFor = 15_000;
const retainFor = 120_000;
const changeKey = 'yemma:catalog-change';

function invalidate() {
  cache.clear();
  requests.forEach(request => request.controller.abort());
  requests.clear();
}

export function notifyCatalogChange() {
  invalidate();
  try { localStorage.setItem(changeKey, crypto.randomUUID()); } catch { /* Storage may be unavailable. */ }
}

export function useCatalogResource<T>(load: (signal: AbortSignal) => Promise<T>, key?: string) {
  const [state, setState] = useState<{ data?: T; error: boolean }>({ error: false });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let controller: AbortController;
    let release: (() => void) | undefined;
    let active = true;
    function refresh(force = false) {
      if (!active) return;
      const cached = key ? cache.get(key) : undefined;
      if (cached && Date.now() - cached.at < retainFor) {
        setState({ data: cached.data as T, error: false });
        if (!force && Date.now() - cached.at < freshFor) return;
      }
      if (key) {
        if (release) return;
        let entry = requests.get(key);
        if (!entry) {
          const controller = new AbortController();
          const promise = load(controller.signal).then(data => {
            controller.signal.throwIfAborted();
            cache.delete(key);
            cache.set(key, { data, at: Date.now() });
            if (cache.size > 40) cache.delete(cache.keys().next().value!);
            return data;
          }).finally(() => {
            if (requests.get(key)?.controller === controller) requests.delete(key);
          });
          entry = { controller, promise, users: 0 };
          requests.set(key, entry);
        }
        const shared = entry;
        shared.users++;
        release = () => {
          if (--shared.users === 0 && requests.get(key) === shared) {
            // Let the destination page adopt the request during client navigation.
            setTimeout(() => {
              if (shared.users === 0 && requests.get(key) === shared) {
                requests.delete(key);
                shared.controller.abort();
              }
            }, 250);
          }
          release = undefined;
        };
        shared.promise.then(
          data => { if (active) setState({ data: data as T, error: false }); },
          () => { if (active) setState(previous => ({ ...previous, error: true })); },
        ).finally(() => release?.());
        return;
      }
      controller?.abort();
      const request = new AbortController();
      controller = request;
      load(request.signal).then(
        (data) => { if (!request.signal.aborted) setState({ data, error: false }); },
        () => { if (!request.signal.aborted) setState({ error: true }); },
      );
    }

    refresh(attempt > 0);
    const onFocus = () => refresh();
    const onChange = (event: StorageEvent) => {
      if (key && event.key === changeKey) {
        invalidate();
        setAttempt(value => value + 1);
      }
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('storage', onChange);
    return () => {
      active = false;
      release?.();
      controller?.abort();
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('storage', onChange);
    };
  }, [load, attempt, key]);

  return {
    ...state,
    loading: state.data === undefined && !state.error,
    retry: () => { setState({ error: false }); setAttempt((value) => value + 1); },
  };
}
