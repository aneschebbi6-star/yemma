'use client';

import { useEffect, useState } from 'react';
import type { CartItem } from '@/types';
import { getCart, refreshCart } from './cart';

export function useCart(enabled = true) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let controller: AbortController;
    const sync = () => setItems(getCart());
    const check = async () => {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      sync();
      setLoading(true);
      setError('');
      try {
        const result = await refreshCart(request.signal);
        if (request.signal.aborted) return;
        setItems(result.items);
        if (result.notice) setNotice(result.notice);
      } catch {
        if (!request.signal.aborted) setError('Impossible de vérifier le panier. Réessayez dans un instant.');
      } finally {
        if (!request.signal.aborted) setLoading(false);
      }
    };

    void check();
    window.addEventListener('cart_updated', sync);
    window.addEventListener('storage', check);
    window.addEventListener('focus', check);
    return () => {
      controller.abort();
      window.removeEventListener('cart_updated', sync);
      window.removeEventListener('storage', check);
      window.removeEventListener('focus', check);
    };
  }, [attempt, enabled]);

  return { items, loading, error, notice, retry: () => setAttempt((value) => value + 1) };
}
