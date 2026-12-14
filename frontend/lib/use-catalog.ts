'use client';

import { useEffect, useState } from 'react';

export function useCatalogResource<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<{ data?: T; error: boolean }>({ error: false });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let controller: AbortController;
    function refresh() {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      load(request.signal).then(
        (data) => { if (!request.signal.aborted) setState({ data, error: false }); },
        () => { if (!request.signal.aborted) setState({ error: true }); },
      );
    }

    refresh();
    window.addEventListener('focus', refresh);
    return () => {
      controller.abort();
      window.removeEventListener('focus', refresh);
    };
  }, [load, attempt]);

  return {
    ...state,
    loading: state.data === undefined && !state.error,
    retry: () => { setState({ error: false }); setAttempt((value) => value + 1); },
  };
}
