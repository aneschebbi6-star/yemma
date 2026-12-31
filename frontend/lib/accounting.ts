import { adminFetch } from './admin-api';

export const accountingPath = '/api/v1/admin/accounting';

export type Role = 'manager' | 'accountant' | 'cashier';
export type Access = { enabled: boolean; paused: boolean; role: Role | null; today: string; admin_id: number };
export type PageResult<T> = { items: T[]; has_more: boolean };

async function check(response: Response) {
  if (response.ok) return response;
  const body = await response.json().catch(() => null);
  if (typeof body?.detail === 'string') throw new Error(body.detail);
  if (Array.isArray(body?.detail)) {
    const fields = body.detail.map((item: { loc?: string[] }) => item.loc?.at(-1)).filter(Boolean);
    throw new Error(`Vérifiez les champs saisis${fields.length ? ` (${fields.join(', ')})` : ''}.`);
  }
  throw new Error(`La demande a échoué (${response.status}).`);
}

export async function accountingGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await check(await adminFetch(accountingPath + path, { signal }));
  return response.json();
}

export async function accountingWrite(path: string, input: Record<string, unknown>, attempts: Map<string, string>) {
  const body = JSON.stringify(input);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(path + '\n' + body));
  const signature = 'yemma.finance.' + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  let key = attempts.get(signature);
  try { key ??= sessionStorage.getItem(signature) ?? undefined; } catch { /* Storage may be disabled. */ }
  key ??= crypto.randomUUID();
  attempts.set(signature, key);
  try { sessionStorage.setItem(signature, key); } catch { /* The key remains available in memory. */ }
  const response = await check(await adminFetch(accountingPath + path, {
    method: 'POST', body, headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
  }));
  const result = await response.json() as { id: number | string };
  attempts.delete(signature);
  try { sessionStorage.removeItem(signature); } catch { /* Storage may be disabled. */ }
  return result;
}

const moneyFormat = new Intl.NumberFormat('fr-TN', { minimumFractionDigits: 3, maximumFractionDigits: 3 });

export function formatMoney(value?: string | null) {
  return value == null ? '—' : `${moneyFormat.format(Number(value))} TND`;
}

const dateFormat = new Intl.DateTimeFormat('fr-TN', { dateStyle: 'medium', timeZone: 'Africa/Tunis' });

export function formatDay(value?: string | null) {
  if (!value) return '—';
  return dateFormat.format(new Date(value.length === 10 ? `${value}T12:00:00Z` : value));
}

export const methods = { cash: 'Espèces', card: 'Carte', bank: 'Virement', online: 'En ligne', courier: 'Livreur' };
export const sources = { order: 'Commande Yemma', on_site: 'Sur place', takeaway: 'À emporter', phone: 'Téléphone / WhatsApp', event: 'Traiteur', platform: 'Plateforme' };
export const categories = { ingredients: 'Matières premières', packaging: 'Emballages', delivery: 'Livraison', fees: 'Commissions', rent: 'Loyer', utilities: 'Énergie', maintenance: 'Entretien', staff: 'Personnel', equipment: 'Équipements', other: 'Autres' };
export const roles = { manager: 'Gérant', accountant: 'Comptable', cashier: 'Caisse' };
export const movementLabels: Record<string, string> = {
  receipt: 'Encaissement', refund: 'Remboursement', reversal: 'Neutralisation', supplier_payment: 'Règlement fournisseur',
  supplier_refund: 'Remboursement fournisseur',
  deposit: 'Apport d’espèces', bank_deposit: 'Remise en banque', adjustment_in: 'Ajustement entrant', adjustment_out: 'Ajustement sortant',
};
