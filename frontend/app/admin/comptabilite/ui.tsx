'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, LoaderCircle, RefreshCw, X } from 'lucide-react';
import styles from './finance.module.css';
import AdminDialog from '@/components/AdminDialog';
import { accountingGet, accountingWrite, type PageResult } from '@/lib/accounting';

export const panelClass = styles.panel;
export const inputClass = 'min-h-11 w-full rounded-xl border border-[#DFE3DB] bg-white px-3 py-2 text-sm text-[#123328] focus:outline-none focus:ring-2 focus:ring-[#A77B3D]';
export const buttonClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#123B2C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#205640] focus-visible:ring-2 focus-visible:ring-[#A77B3D] disabled:opacity-50';
export const outlineClass = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#DFE3DB] bg-white px-3 py-2 text-sm font-semibold text-[#123328] hover:bg-[#F5F7F2] focus-visible:ring-2 focus-visible:ring-[#A77B3D] disabled:opacity-50';

export function useResource<T>(path: string | null, revision: number) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ path: string; revision: number; attempt: number; data?: T; error?: string; updated?: Date }>();
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    accountingGet<T>(path, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ path, revision, attempt, data, updated: new Date() });
    }, error => {
      if (!controller.signal.aborted) setResult({ path, revision, attempt, error: error instanceof Error ? error.message : 'Chargement impossible.' });
    });
    return () => controller.abort();
  }, [path, revision, attempt]);
  if (!path || result?.path !== path) return undefined;
  return { ...result, loading: result.revision !== revision || result.attempt !== attempt, retry: () => setAttempt(n => n + 1) };
}

export function DataState({ resource }: { resource: ReturnType<typeof useResource<unknown>> }) {
  if (resource?.error && !resource.loading) return <div role="alert" className={styles.error}>{resource.error}
    <button type="button" onClick={resource.retry}><RefreshCw size={14} aria-hidden />Réessayer</button></div>;
  if (resource?.data == null) return <p role="status" className="flex items-center gap-2 p-4 text-sm text-[#536057]"><LoaderCircle className="size-4 motion-safe:animate-spin" />Chargement…</p>;
  return null;
}

export function Grid({ headers, rows, empty }: { headers: string[]; rows: { key: number | string; cells: ReactNode[] }[]; empty: string }) {
  if (!rows.length) return <p className="rounded-xl border border-dashed border-[#E5E4D9] bg-[#F9FAF7] p-5 text-sm text-[#536057]">{empty}</p>;
  return (
    <div className={styles.table}>
      <table className="w-full text-left text-sm">
        <thead className="bg-[#F5F7F3] text-xs text-[#495B50]">
          <tr>{headers.map(header => <th key={header} scope="col" className="px-4 py-3 font-semibold">{header}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-[#EDF0E9]">
          {rows.map(row => <tr key={row.key} className="align-middle hover:bg-[#FCFDFB]">{row.cells.map((cell, index) => <td key={index} data-label={headers[index]} className="px-4 py-3"><div>{cell}</div></td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

export function Paging<T>({ page, result, onChange }: { page: number; result: PageResult<T>; onChange: (page: number) => void }) {
  if (page === 1 && !result.has_more) return null;
  return <div className="mt-4 flex items-center justify-end gap-3 text-sm">
    <button className={outlineClass} disabled={page === 1} onClick={() => onChange(page - 1)} aria-label="Page précédente"><ChevronLeft className="size-4" /></button>
    <span>Page {page}</span>
    <button className={outlineClass} disabled={!result.has_more} onClick={() => onChange(page + 1)} aria-label="Page suivante"><ChevronRight className="size-4" /></button>
  </div>;
}

export type Field = {
  name: string;
  label: string;
  type?: 'date' | 'month' | 'money' | 'file' | 'select' | 'number';
  initial?: string;
  optional?: boolean;
  options?: Record<string, string>;
};
export type Values = Record<string, string | null>;

export type EditorConfig = {
  title: string;
  path: string | ((values: Values) => string);
  fields: Field[];
  note?: string;
  balance?: string;
  payload?: (values: Values) => Record<string, unknown>;
  after?: (id: string | number) => void;
};

async function filePayload(file: File) {
  if (file.size > 4 * 1024 * 1024) throw new Error('Le justificatif dépasse 4 Mio.');
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Le justificatif est illisible.'));
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1]);
    reader.readAsDataURL(file);
  });
}

export function Editor({ config, close, saved, attempts }: {
  config: EditorConfig;
  close: () => void;
  saved: () => void;
  attempts: Map<string, string>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [received, setReceived] = useState(config.balance ?? '');
  const [second, setSecond] = useState('');
  const [method, setMethod] = useState(config.fields.find(field => field.name === 'method')?.initial ?? '');
  const inFlight = useRef(false);
  const millis = (value: string) => {
    if (!/^\d+([.,]\d{1,3})?$/.test(value)) return null;
    const [whole, fraction = ''] = value.replace(',', '.').split('.');
    return BigInt(whole + fraction.padEnd(3, '0'));
  };
  const balance = millis(config.balance ?? '');
  const paid = millis(received);
  const extra = millis(second || '0');
  const remaining = balance !== null && paid !== null && extra !== null ? balance - paid - extra : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const form = new FormData(event.currentTarget);
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      const values: Values = {};
      for (const field of config.fields) {
        const value = form.get(field.name);
        if (value instanceof File) {
          if (value.size > 0) {
            values[field.name] = await filePayload(value);
            values.filename = value.name;
          }
        } else {
          const text = value?.trim() || null;
          values[field.name] = field.type === 'money' && text ? text.replace(',', '.') : text;
        }
      }
      const path = typeof config.path === 'function' ? config.path(values) : config.path;
      const result = await accountingWrite(path, config.payload?.(values) ?? values, attempts);
      config.after?.(result.id);
      saved();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'L’opération n’a pas été confirmée. Réessayez avec la même saisie.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <AdminDialog labelledBy="accounting-editor-title" onClose={() => { if (!busy) close(); }} className="overflow-y-auto p-3 sm:p-8">
      <form onSubmit={submit} className={styles.editor}>
        <div className={styles.detailTitle}>
          <h2 id="accounting-editor-title">{config.title}</h2>
          <button type="button" aria-label="Fermer le formulaire" className={outlineClass} disabled={busy} onClick={close}><X size={17} aria-hidden /></button>
        </div>
        {config.note && <p className="text-sm leading-6 text-[#536057]">{config.note}</p>}
        {method === 'cash' && <p className="rounded-xl bg-yemma-ivory p-3 text-sm">Les espèces nécessitent une caisse ouverte. <a className="font-semibold underline" href="/admin/comptabilite?vue=caisse" target="_blank" rel="noreferrer">Ouvrir la caisse dans un nouvel onglet</a>. Revenez ici pour confirmer la saisie.</p>}
        {config.fields.filter(field => !(field.name === 'payment_ref' && ['', 'pending', 'cash'].includes(method))).map(field => (
          <label key={field.name} className="block space-y-1.5 text-sm font-medium">
            <span>{field.label}{field.optional && <small> · Facultatif</small>}</span>
            {field.type === 'select' ? (
              <select onChange={e => { if (field.name === 'method') setMethod(e.target.value); }} name={field.name} className={inputClass} defaultValue={field.initial ?? ''} required={!field.optional}>
                <option value="">Sélectionner</option>
                {Object.entries(field.options ?? {}).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            ) : (
              <input onChange={e => { if (field.name === 'amount') setReceived(e.target.value); if (field.name === 'other_amount') setSecond(e.target.value); }} name={field.name} type={field.type === 'money' ? 'text' : field.type ?? 'text'} className={inputClass}
                defaultValue={field.initial} required={!field.optional} maxLength={field.type === 'money' ? 15 : 180}
                accept={field.type === 'file' ? 'application/pdf,image/png,image/jpeg' : undefined}
                inputMode={field.type === 'money' ? 'decimal' : undefined}
                pattern={field.type === 'money' ? '[0-9]+([.,][0-9]{1,3})?' : undefined}
                min={field.type === 'number' ? 1 : undefined} />
            )}
          </label>
        ))}
        {remaining !== null && <p role="status" className="rounded-xl bg-yemma-ivory p-3 text-sm">{remaining < BigInt(0) ? 'Le montant dépasse le solde.' : 'Reste après paiement · ' + String(remaining / BigInt(1000)) + ',' + String(remaining % BigInt(1000)).padStart(3,'0') + ' TND'}</p>}
        {error && <p className="rounded-xl bg-[#FFF1EB] p-3 text-sm text-[#852F25]" role="alert">{error}</p>}
        <div className={styles.footer}>
          <button type="button" className={outlineClass} onClick={close} disabled={busy}>Fermer</button>
          <button className={buttonClass} disabled={busy || (remaining !== null && remaining < BigInt(0))}>{busy ? 'Vérification…' : 'Confirmer'}</button>
        </div>
      </form>
    </AdminDialog>
  );
}
