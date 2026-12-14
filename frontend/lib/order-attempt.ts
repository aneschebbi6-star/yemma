export type OrderAttempt<T> = { key: string; data: T };

export function readOrderAttempt<T>(slot: string): OrderAttempt<T> | null {
  const value = sessionStorage.getItem(slot);
  return value ? JSON.parse(value) as OrderAttempt<T> : null;
}

export function beginOrderAttempt<T>(slot: string, data: T): OrderAttempt<T> {
  const existing = readOrderAttempt<T>(slot);
  if (existing) return existing;
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  const attempt = { key, data };
  sessionStorage.setItem(slot, JSON.stringify(attempt));
  return attempt;
}

export function finishOrderAttempt(slot: string, key: string) {
  if (readOrderAttempt(slot)?.key === key) sessionStorage.removeItem(slot);
}

export async function sendOrderAttempt<T>(
  url: string,
  attempt: OrderAttempt<{ payload: object }>,
  send: (url: string, init: RequestInit) => Promise<Response> = fetch,
): Promise<T> {
  const response = await send(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ...attempt.data.payload, idempotency_key: attempt.key }),
  });
  const result = await response.json();
  if (response.status === 201 && typeof result?.order_number === 'string' && result.order_number) {
    return result as T;
  }
  const rejected = response.status === 400 || response.status === 422 || response.status === 410;
  throw new OrderAttemptError(
    typeof result?.detail === 'string' ? result.detail : 'Impossible de vérifier l’enregistrement de la commande.',
    rejected,
  );
}

export class OrderAttemptError extends Error {
  constructor(message: string, readonly rejected: boolean) {
    super(message);
  }
}
