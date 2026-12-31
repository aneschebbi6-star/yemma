'use client';

import Management from './management';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import AdminDialog from '@/components/AdminDialog';
import styles from './finance.module.css';
import dashboard from '../dashboard/dashboard.module.css';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, ChevronDown, ChevronRight, CircleHelp, X, Banknote, ClipboardList, FileText, Landmark, Plus, ReceiptText, RefreshCw, Settings2, Wallet } from 'lucide-react';
import { Suspense, useRef, useState, type ReactNode } from 'react';
import { accountingPath, categories, formatDay, formatMoney, methods, movementLabels, roles, sources, type Access, type PageResult, type Role } from '@/lib/accounting';
import { buttonClass, DataState, Editor, Grid, inputClass, outlineClass, Paging, panelClass, useResource, type EditorConfig, type Field } from './ui';

const tabs = [
  { id: 'summary', slug: 'synthese', label: 'Ventes et dépenses', Icon: Wallet },
  { id: 'sales', slug: 'ventes', label: 'Ventes', Icon: ReceiptText },
  { id: 'expenses', slug: 'depenses', label: 'Dépenses', Icon: FileText },
  { id: 'cash', slug: 'caisse', label: 'Caisse', Icon: Banknote },
  { id: 'settlements', slug: 'rapprochements', label: 'Rapprochements', Icon: Landmark },
  { id: 'documents', slug: 'factures', label: 'Factures', Icon: ClipboardList },
  { id: 'journal', slug: 'journal', label: 'Journal', Icon: ReceiptText },
  { id: 'management', slug: 'rapports', label: 'Rapports financiers', Icon: Landmark },
  { id: 'reports', slug: 'clotures', label: 'Clôtures et exports', Icon: ClipboardList },
  { id: 'settings', slug: 'parametres', label: 'Paramètres', Icon: Settings2 },
] as const;
type Tab = typeof tabs[number]['id'];

type Movement = { id: number; kind: string; method: keyof typeof methods; amount: string; direction: number; effective_on: string; reference: string | null; reason: string | null };
type Line = { description: string; quantity?: number; unit_price?: string; total: string };
type Sale = {
  id: number; reference: string; label: string; order_id: number | null; source: keyof typeof sources; due_on: string | null;
  total: string; realized_on: string | null; legacy_status: string | null; reviewed_on: string | null; cancelled_on: string | null;
  to_collect: string; to_refund: string; net: string; movements?: Movement[]; lines?: Line[];
};
type Expense = { id: number; original_id: number | null; supplier: string | null; description: string | null; reference: string; category: string; effective_on: string; due_on: string | null; total: string; due: string; to_refund: string; attachment_id: number | null; movements?: Movement[] };
type Cash = { id: number; opened_on: string; closed_on: string | null; opening: string; expected: string; counted: string | null; difference: string | null; movements?: Movement[] };
type Document = { id: number; sale_id: number; original_id: number | null; customer_label: string; kind: 'invoice' | 'credit'; number: string | null; total: string; source: string | null; issued_on: string | null; voided_on: string | null; attachment_id: number | null; lines: Line[] };
type FinanceProps = { revision: number; access: Access; open: (editor: EditorConfig) => void };

const amount = (name = 'amount', label = 'Montant (TND)', initial?: string): Field => ({ name, label, type: 'money', initial });
const dated = (today: string, label = 'Date de l’opération'): Field => ({ name: 'effective_on', type: 'date', label, initial: today });
const reason = (optional = false): Field => ({ name: 'reason', label: 'Motif', optional });
const proof: Field = { name: 'file', label: 'Justificatif (PDF, PNG ou JPEG, 4 Mio maximum)', type: 'file' };
const reference: Field = { name: 'reference', label: 'Référence' };
const selectField = (name: string, label: string, options: Record<string, string>, optional = false): Field => ({ name, label, type: 'select', options, optional });

function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return <header className="mb-5 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">{title}</h2>{children}</header>;
}

function Action({ label, onClick, target }: { target?: HTMLElement | null; label: string; onClick: () => void }) {
  if (target === null) return null;
  const button = <button type="button" onClick={onClick} className={target && label === 'Ajouter une dépense' ? outlineClass : buttonClass}><Plus className="size-4" aria-hidden="true" />{label}</button>;
  return target ? createPortal(button, target) : button;
}

function Attachment({ id }: { id: number }) {
  return <a className="font-medium text-[#195943] underline underline-offset-4" href={accountingPath + '/attachments/' + id}>Justificatif</a>;
}

const time = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Tunis', hour: '2-digit', minute: '2-digit' });

function Detail({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  return <AdminDialog labelledBy="finance-detail" className="overflow-y-auto p-3 sm:p-8" onClose={close}>
    <div className={styles.detail}>
      <div className={styles.detailTitle}><h2 id="finance-detail">{title}</h2>
        <button className={outlineClass} aria-label="Fermer le détail" onClick={close}><X size={17} aria-hidden /></button>
      </div>
      {children}
    </div>
  </AdminDialog>;
}

type RecentItem = { id: number; title: string; info: string; status: string; total: string };

function Recent({ items, select, empty }: { items: RecentItem[]; select: (id: number) => void; empty: string }) {
  if (!items.length) return <p className={dashboard.empty}>{empty}</p>;
  return <ul>{items.slice(0, 5).map(item => {
    const tone = ['Soldée', 'Réglée'].includes(item.status) ? 'green'
      : ['Annulée', 'À récupérer', 'À restituer'].includes(item.status) ? 'red'
      : ['Avoir', 'Partiellement réglée'].includes(item.status) ? 'blue' : 'gold';
    return <li key={item.id}>
      <button type="button" className={styles.entry} onClick={() => select(item.id)}>
        <span><b>{item.title}</b><small>{item.info}</small></span>
        <span className={dashboard.status}><span data-tone={tone}>{item.status}</span></span>
        <strong>{formatMoney(item.total)}</strong>
        <ChevronRight size={15} aria-hidden />
      </button>
    </li>;
  })}</ul>;
}

function paymentEditor(path: string, today: string, title: string, limit: string): EditorConfig {
  return {
    title, path, balance: limit, note: `Solde avant le règlement · ${formatMoney(limit)}. Pour un paiement mixte, renseignez un second moyen.`,
    fields: [
      dated(today), amount('amount', 'Montant (TND)', limit), selectField('method', 'Moyen de paiement', methods), { ...reference, optional: true },
      { ...amount('other_amount', 'Second montant (TND)'), optional: true },
      selectField('other_method', 'Second moyen de paiement', methods, true),
      { name: 'other_reference', label: 'Seconde référence', optional: true },
    ],
    payload: v => {
      if (Boolean(v.other_amount) !== Boolean(v.other_method)) throw new Error('Renseignez le montant et le moyen du second règlement.');
      const payments = [{ amount: v.amount, method: v.method, reference: v.reference }];
      if (v.other_amount) payments.push({ amount: v.other_amount, method: v.other_method, reference: v.other_reference });
      return { effective_on: v.effective_on, payments };
    },
  };
}

function MovementTable({ rows, open, access }: { rows: Movement[]; open: FinanceProps['open']; access: Access }) {
  const canCorrect = access.role !== 'cashier' && !access.paused;
  return <Grid headers={['Date', 'Mouvement', 'Montant', 'Référence ou motif', 'Actions']} empty="Aucun mouvement enregistré."
    rows={rows.map(row => ({
      key: row.id,
      cells: [
        formatDay(row.effective_on), <div key="type">{movementLabels[row.kind] ?? row.kind}<p className="text-xs text-[#536057]">{methods[row.method]}</p></div>,
        <span key="sum" className="whitespace-nowrap font-semibold">{row.direction < 0 ? '− ' : ''}{formatMoney(row.amount)}</span>,
        row.reference ?? row.reason ?? '—',
        <div key="actions" className="flex flex-wrap gap-2">
          {canCorrect && ['receipt', 'supplier_payment'].includes(row.kind) && <button className={outlineClass} onClick={() => open({
            title: row.kind === 'receipt' ? 'Confirmer le remboursement' : 'Enregistrer la restitution fournisseur', path: `/payments/${row.id}/refunds`,
            fields: [dated(access.today), amount(), { ...reference, optional: row.method === 'cash' }, reason()],
          })}>{row.kind === 'receipt' ? 'Rembourser' : 'Restitution'}</button>}
          {canCorrect && ['receipt', 'supplier_payment'].includes(row.kind) && <button className={outlineClass} onClick={() => open({
            title: 'Neutraliser une erreur de saisie', path: `/movements/${row.id}/reversals`,
            note: `Mouvement d’origine · ${formatMoney(row.amount)}`, fields: [dated(access.today), reason()],
          })}>Neutraliser</button>}
        </div>,
      ],
    }))} />;
}

function Sales({ access, revision, open, orderId, documents, clearOrder, compact = false, showAll, actionTarget }: FinanceProps & { clearOrder?: () => void; orderId: number | null; documents: (saleId: number) => void; compact?: boolean; actionTarget?: HTMLElement | null; showAll?: () => void }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [source, setSource] = useState('');
  const [state, setState] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const [selected, setSelected] = useState<number | null>(null);
  const origin = useResource<{ sale_id: number | null; reference: string; total: string }>(orderId ? '/orders/' + orderId : null, revision);
  const selectedId = selected ?? origin?.data?.sale_id ?? null;
  const listing = useResource<PageResult<Sale>>('/sales?' + new URLSearchParams({ page: String(page), search, source, state }), revision);
  const history = useResource<PageResult<{ id: number; order_number: string; payment_status: string; total: string }>>(
    state === 'history' && access.role !== 'cashier' ? '/historical-orders?page=' + historyPage : null, revision,
  );
  const detail = useResource<Sale>(selectedId ? '/sales/' + selectedId : null, revision);
  const sale = detail?.data;
  const senior = access.role !== 'cashier';
  const canPay = access.role !== 'accountant' && !access.paused;
  const legacy = (row: Sale) => row.legacy_status && !row.reviewed_on;
  const status = (row: Sale) => legacy(row) ? 'À rapprocher' : row.cancelled_on ? 'Annulée' :
    Number(row.to_refund) > 0 ? 'À restituer' : Number(row.to_collect) === 0 ? 'Soldée' :
    Number(row.net) > 0 ? 'Partiellement réglée' : 'À encaisser';
  const create = () => open(compact ? {
    title: 'Ajouter une vente', path: '/sales',
    note: 'Pour une vente au comptoir. Pour une commande existante, utilisez le bouton Encaisser dans Commandes.',
    fields: [
      { name: 'label', label: 'Article ou prestation' }, amount('total'), dated(access.today, 'Date de la vente'),
      { ...selectField('method', 'Paiement', { pending: 'À encaisser plus tard', ...methods }), initial: 'pending' },
      { name: 'payment_ref', label: 'Référence du paiement (hors espèces)', optional: true },
    ],
    payload: ({ method, payment_ref, ...v }) => ({
      ...v, source: 'on_site', payment: method === 'pending' ? null : { method, amount: v.total, reference: payment_ref },
    }),
    after: id => setSelected(Number(id)),
  } : {
    title: 'Enregistrer une vente externe', path: '/sales',
    fields: [selectField('source', 'Canal', Object.fromEntries(Object.entries(sources).filter(([key]) => key !== 'order'))),
      reference, { name: 'label', label: 'Libellé ou client' }, amount('total'),
      { ...dated(access.today, 'Prestation réalisée le'), initial: undefined, optional: true },
      { name: 'due_on', label: 'Échéance', type: 'date', optional: true },
      { name: 'quote_id', label: 'ID du devis lié', type: 'number', optional: true }],
    payload: v => ({ ...v, quote_id: v.quote_id ? Number(v.quote_id) : null }),
    after: id => setSelected(Number(id)),
  });

  return <>
    {orderId && <div className={panelClass}>
      <Heading title={origin?.data?.reference ?? 'Commande liée'} />
      <DataState resource={origin} />
      {origin?.data && !origin.data.sale_id && !access.paused && <Action label="Ouvrir le dossier financier" onClick={() => open({
        title: 'Lier la commande au registre', path: '/sales',
        note: `${origin.data?.reference} · ${formatMoney(origin.data?.total)}`,
        fields: [], payload: () => ({ order_id: orderId }), after: id => setSelected(Number(id)),
      })} />}
    </div>}
    {selectedId && <Detail title="Détail de la vente" close={() => { setSelected(null); if (origin?.data?.sale_id) clearOrder?.(); }}>
      <DataState resource={detail} />
    {sale && <section className={panelClass}>
      <Heading title={sale.reference}><div className="flex flex-wrap gap-2">
        {sale.order_id && <Link className={outlineClass} href={`/admin/commandes?order=${encodeURIComponent(sale.reference)}`}>Commande</Link>}
        {senior && <button className={outlineClass} onClick={() => documents(sale.id)}>Factures et avoirs</button>}
        {senior && !sale.order_id && !sale.cancelled_on && !access.paused && <button className={outlineClass} onClick={() => open({
          title: 'Rattacher une commande au dossier', path: `/sales/${sale.id}/link-order`,
          fields: [{ name: 'order_id', label: 'ID de la commande', type: 'number' }], payload: v => ({ order_id: Number(v.order_id) }),
        })}>Lier une commande</button>}
      </div></Heading>
      <p className="mb-3 text-sm text-[#536057]">{sale.label} · {sources[sale.source]} · {status(sale)}{sale.realized_on ? ` · Réalisée le ${formatDay(sale.realized_on)}` : ''}</p>
      <dl className="mb-4 grid gap-3 sm:grid-cols-4">
        {[['Montant initial', sale.total], ['Encaissé net', sale.net], ['À encaisser', sale.to_collect], ['À restituer', sale.to_refund]].map(([label, value]) =>
          <div key={label} className="rounded-xl bg-[#F5F7F3] p-3"><dt className="text-xs text-[#536057]">{label}</dt><dd className="mt-1 font-semibold tabular-nums">{formatMoney(value)}</dd></div>)}
      </dl>
      <div className="mb-4 flex flex-wrap gap-2">
        {canPay && !sale.cancelled_on && !legacy(sale) && Number(sale.to_collect) > 0 &&
          <Action label="Encaisser" onClick={() => open(paymentEditor(`/sales/${sale.id}/payments`, access.today, 'Encaisser la vente', sale.to_collect))} />}
        {canPay && !sale.cancelled_on && !sale.realized_on && !sale.legacy_status && <button className={outlineClass} onClick={() => open({
          title: 'Confirmer la prestation', path: `/sales/${sale.id}/realize`, fields: [dated(access.today, 'Date de réalisation')],
        })}>Marquer comme réalisée</button>}
        {!access.paused && senior && legacy(sale) && <button className={outlineClass} onClick={() => open({
          title: 'Valider le solde d’ouverture', path: `/sales/${sale.id}/review`,
          note: 'Saisissez le reste à encaisser vérifié sur les pièces. Un solde nul clôt le rapprochement sans créer de recette.',
          fields: [dated(access.today, 'Date de reprise'), amount('amount_due', 'Solde validé (TND)'), reason()],
        })}>Rapprocher l’historique</button>}
        {!access.paused && senior && !sale.order_id && !sale.realized_on && !sale.cancelled_on && <button className={outlineClass} onClick={() => open({
          title: 'Annuler la vente', path: `/sales/${sale.id}/cancel`, fields: [dated(access.today), reason()],
        })}>Annuler la vente</button>}
      </div>
      {!!sale.lines?.length && <details className="mb-4 rounded-xl border border-[#E7EAE3] p-3">
        <summary className="cursor-pointer text-sm font-semibold">Lignes de vente</summary>
        <ul className="mt-2 space-y-2 text-sm">{sale.lines.map((line, index) => <li key={index} className="flex justify-between gap-3"><span>{line.description}{line.quantity ? ` × ${line.quantity}` : ''}</span><span>{formatMoney(line.total)}</span></li>)}</ul>
      </details>}
      <MovementTable rows={sale.movements ?? []} open={open} access={access} />
    </section>}
    </Detail>}
    <section className={compact ? styles.recent : panelClass}>
      <Heading title="Ventes">{compact && <button className={styles.all} onClick={showAll} aria-label="Voir toutes les ventes">Tout voir <ArrowRight size={15} aria-hidden /></button>}{canPay && <Action target={actionTarget} label="Ajouter une vente" onClick={create} />}</Heading>
      {!compact && <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-sm"><span>Référence</span><input className={inputClass} type="search" value={search} onChange={e => { setPage(1); setSearch(e.target.value); }} placeholder="Rechercher une référence" /></label>
        <label className="space-y-1 text-sm"><span>Canal</span><select className={inputClass} value={source} onChange={e => { setPage(1); setSource(e.target.value); }}><option value="">Tous les canaux</option>{Object.entries(sources).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label className="space-y-1 text-sm"><span>Suivi</span><select className={inputClass} value={state} onChange={e => { setPage(1); setState(e.target.value); }}><option value="">Toutes les ventes</option><option value="realized">Prestations réalisées</option><option value="cancelled">Ventes annulées</option><option value="history">Historique à rapprocher</option></select></label>
      </div>}
      <DataState resource={listing} />
      {listing?.data && compact && <Recent select={setSelected} empty="Aucune vente enregistrée."
        items={listing.data.items.map(row => ({
          id: row.id, title: row.label, status: status(row), total: row.total,
          info: [row.realized_on && formatDay(row.realized_on), row.reference].filter(Boolean).join(' · '),
        }))} />}
      {listing?.data && !compact && <>
        <Grid headers={['Vente', 'Canal', 'Statut', 'Total', 'À encaisser', 'Détail']} empty="Aucune vente pour ces filtres." rows={listing.data.items.map(row => ({
          key: row.id, cells: [<span key="sale">{row.label}<small className="block text-[#536057]">{row.reference}</small></span>, sources[row.source], status(row), formatMoney(row.total), formatMoney(row.to_collect),
            <button key="detail" className={outlineClass} onClick={() => setSelected(row.id)}>Ouvrir</button>],
        }))} />
        <Paging page={page} result={listing.data} onChange={setPage} />
      </>}
    </section>
    {state === 'history' && senior && <section className={panelClass}>
      <Heading title="Commandes historiques à reprendre" />
      <DataState resource={history} />
      {history?.data && <>
        <Grid headers={['Commande', 'Total', 'Action']} empty="Aucune commande historique à rattacher." rows={history.data.items.map(row => ({
          key: row.id, cells: [row.order_number, formatMoney(row.total), !access.paused && <button key="link" className={outlineClass} onClick={() => open({
            title: 'Reprendre la commande', path: '/sales', fields: [], note: row.order_number,
            payload: () => ({ order_id: row.id }), after: id => setSelected(Number(id)),
          })}>Rattacher</button>],
        }))} />
        <Paging page={historyPage} result={history.data} onChange={setHistoryPage} />
      </>}
    </section>}
  </>;
}

function Expenses({ access, revision, open, options, compact = false, showAll, actionTarget }: FinanceProps & { options: Record<string, string>; compact?: boolean; actionTarget?: HTMLElement | null; showAll?: () => void }) {
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number | null>(null);
  const [filter, setFilter] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const params = new URLSearchParams({ page: String(page), category: filter, search });
  if (from) params.set('start', from);
  if (to) params.set('end', to);
  const listing = useResource<PageResult<Expense>>('/expenses?' + params, revision);
  const suppliers = useResource<{ id: number; name: string }[]>(compact ? null : '/suppliers', revision);
  const detail = useResource<Expense>(selected ? '/expenses/' + selected : null, revision);
  const expense = detail?.data;
  return <>
    {selected && <Detail title="Détail de la dépense" close={() => setSelected(null)}>
      <DataState resource={detail} />
    {expense && <section className={panelClass}>
      <Heading title={expense.reference}>
        {!access.paused && !expense.original_id && <div className="flex flex-wrap gap-2">
          {Number(expense.due) > 0 && <Action label="Régler la dépense" onClick={() => open(
            paymentEditor(`/expenses/${expense.id}/payments`, access.today, 'Régler le fournisseur', expense.due),
          )} />}
          <button className={outlineClass} onClick={() => open({
            title: 'Corriger les détails', path: '/expenses/' + expense.id + '/correct',
            fields: [{...selectField('name','Catégorie',options),initial:expense.category},
              {name:'description',label:'Description',initial:expense.description ?? undefined}, reason()],
          })}>Corriger les détails</button>
          <button className={outlineClass} onClick={() => open({ title: 'Rattacher un avoir fournisseur', path: `/expenses/${expense.id}/credits`,
            fields: [dated(access.today), reference, amount('total'), reason(), proof],
          })}>Avoir fournisseur</button>
        </div>}
      </Heading>
      <p className="mb-4 text-sm text-[#536057]">{expense.description ?? expense.supplier ?? expense.reference} · {Number(expense.to_refund) > 0 ? `À récupérer ${formatMoney(expense.to_refund)}` : `À régler ${formatMoney(expense.due)}`} · {expense.attachment_id && <Attachment id={expense.attachment_id} />}</p>
      <MovementTable rows={expense.movements ?? []} access={access} open={open} />
    </section>}
    </Detail>}
    <section className={compact ? styles.recent : panelClass}>
      <Heading title="Dépenses">{compact && <button className={styles.all} onClick={showAll} aria-label="Voir toutes les dépenses">Tout voir <ArrowRight size={15} aria-hidden /></button>}
        {!access.paused && <div className="flex flex-wrap gap-2">
          {!compact && <><button className={outlineClass} onClick={() => open({ title: 'Créer un fournisseur', path: '/suppliers', fields: [{ name: 'name', label: 'Nom du fournisseur' }] })}>Nouveau fournisseur</button>
          <button className={outlineClass} onClick={() => open({ title: "Nouvelle catégorie", path: "/expense-categories", fields: [{name:"name",label:"Nom"}] })}>Nouvelle catégorie</button></>}
          <Action target={actionTarget} label="Ajouter une dépense" onClick={() => {
            if (compact) {
              const ref = 'DEP-' + crypto.randomUUID();
              open({
                title: 'Ajouter une dépense', path: '/expenses',
                note: 'Choisissez le moyen utilisé si la dépense a déjà été payée. Un justificatif peut être joint.',
                fields: [{ name: 'description', label: 'Description de la dépense' }, amount('total'), dated(access.today),
                  selectField('category', 'Catégorie', options),
                  { ...selectField('method', 'Paiement', { pending: 'À payer plus tard', ...methods }), initial: 'pending' },
                  { name: 'payment_ref', label: 'Référence du paiement (hors espèces)', optional: true }, { ...proof, optional: true }],
                payload: ({ method, payment_ref, ...v }) => ({
                  ...v, reference: ref,
                  payment: method === 'pending' ? null : { method, reference: payment_ref, amount: v.total },
                }),
                after: id => setSelected(Number(id)),
              });
              return;
            }
            open({
            title: 'Enregistrer une dépense', path: '/expenses',
            fields: [selectField('supplier_id', 'Fournisseur', Object.fromEntries((suppliers?.data ?? []).map(row => [row.id, row.name])), true),
              reference, { name: 'description', label: 'Description' }, selectField('category', 'Catégorie', options), amount('total'), dated(access.today, 'Date du justificatif'),
              { name: 'due_on', label: 'Échéance', type: 'date', optional: true }, { ...proof, optional: true },
              selectField('method', 'Mode de paiement (vide si non payée)', methods, true),
              { name: 'payment_ref', label: 'Référence du règlement hors espèces', optional: true }],
            payload: ({method, payment_ref, ...v}) => ({ ...v, supplier_id: v.supplier_id ? Number(v.supplier_id) : null, payment: method ? {method, reference:payment_ref, amount:v.total} : null }),
            after: id => setSelected(Number(id)),
            });
          }} />
        </div>}
      </Heading>
      <DataState resource={listing} />
      {!compact && <div className="mb-4 grid gap-2 sm:grid-cols-4">
        <input aria-label="Rechercher une dépense" placeholder="Référence ou description" className={inputClass} value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
        <select aria-label="Catégorie" className={inputClass} value={filter} onChange={e => {setFilter(e.target.value); setPage(1);}}><option value="">Toutes les catégories</option>{Object.entries(options).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select>
        <input aria-label="Date de début" type="date" className={inputClass} value={from} onChange={e => {setFrom(e.target.value); setPage(1);}} />
        <input aria-label="Date de fin" type="date" className={inputClass} value={to} onChange={e => {setTo(e.target.value); setPage(1);}} />
      </div>}
      {!compact && suppliers?.error && <DataState resource={suppliers} />}
      {listing?.data && compact && <Recent select={setSelected} empty="Aucune dépense enregistrée."
        items={listing.data.items.map(row => ({
          id: row.id, title: row.description ?? row.supplier ?? row.reference, total: row.total,
          info: formatDay(row.effective_on) + ' · ' + (options[row.category] ?? row.category),
          status: row.original_id ? 'Avoir' : Number(row.to_refund) > 0 ? 'À récupérer' : Number(row.due) > 0 ? 'À payer' : 'Réglée',
        }))} />}
      {listing?.data && !compact && <>
        <Grid headers={['Pièce', 'Fournisseur', 'Catégorie', 'Échéance', 'Total', 'À régler', 'Détail']} empty="Aucune dépense enregistrée sur cette liste." rows={listing.data.items.map(row => ({
          key: row.id, cells: [row.original_id ? `Avoir · ${row.reference}` : row.reference, row.description ?? row.supplier, options[row.category] ?? row.category, formatDay(row.due_on), formatMoney(row.total), formatMoney(row.due),
            <button key="open" className={outlineClass} onClick={() => setSelected(row.id)}>Ouvrir</button>],
        }))} />
        <Paging page={page} result={listing.data} onChange={setPage} />
      </>}
    </section>
  </>;
}

function CashView({ access, revision, open }: FinanceProps) {
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number | null>(null);
  const listing = useResource<PageResult<Cash> & { active: boolean }>('/cash-sessions?page=' + page, revision);
  const current = listing?.data?.items.find(row => !row.closed_on);
  const selectedId = selected ?? current?.id ?? null;
  const detail = useResource<Cash>(selectedId ? '/cash-sessions/' + selectedId : null, revision);
  const session = detail?.data;
  const operator = access.role !== 'accountant' && !access.paused;
  const kinds: Record<string, string> = { deposit: 'Apport d’espèces', bank_deposit: 'Remise en banque' };
  if (access.role === 'manager') Object.assign(kinds, { adjustment_in: 'Ajustement entrant', adjustment_out: 'Ajustement sortant' });

  return <>
    <section className={panelClass}>
      <Heading title="Session de caisse">
        {listing?.data && !listing.data.active && operator && <Action label="Ouvrir la caisse" onClick={() => open({
          title: 'Ouvrir la caisse', path: '/cash-sessions',
          fields: [dated(access.today), amount('opening', 'Fonds d’ouverture (TND)')], after: id => { setPage(1); setSelected(Number(id)); },
        })} />}
      </Heading>
      {selectedId && <DataState resource={detail} />}
      {session && <>
        <p className="mb-4 text-sm text-[#536057]">Session {session.id} · Ouverte le {formatDay(session.opened_on)} · {session.closed_on ? 'Clôturée' : 'En cours'}</p>
        <dl className="mb-4 grid gap-3 sm:grid-cols-4">
          {[['Fonds initial', session.opening], ['Espèces attendues', session.expected], ['Comptées', session.counted], ['Écart', session.difference]].map(([label, value]) =>
            <div key={label} className="rounded-xl bg-[#F5F7F3] p-3"><dt className="text-xs text-[#536057]">{label}</dt><dd className="mt-1 font-semibold">{formatMoney(value)}</dd></div>)}
        </dl>
        {operator && !session.closed_on && <div className="mb-4 flex flex-wrap gap-2">
          <Action label="Mouvement de caisse" onClick={() => open({
            title: 'Saisir un mouvement de caisse', path: `/cash-sessions/${session.id}/movements`,
            fields: [dated(access.today), selectField('kind', 'Nature du mouvement', kinds), amount(), reason()],
          })} />
          <button className={outlineClass} onClick={() => open({
            title: 'Clôturer la caisse', path: `/cash-sessions/${session.id}/close`,
            note: `Montant attendu · ${formatMoney(session.expected)}. Indiquez le montant compté physiquement.`,
            fields: [dated(access.today), amount('counted', 'Montant compté (TND)'), reason(true)],
          })}>Clôturer</button>
        </div>}
        <MovementTable rows={session.movements ?? []} access={access} open={open} />
      </>}
      {!selectedId && listing?.data && <p className="text-sm text-[#536057]">{listing.data.active ? 'Une caisse est ouverte par un autre opérateur.' : 'Aucune session sélectionnée.'}</p>}
    </section>
    <section className={panelClass}>
      <Heading title="Historique de caisse" />
      <DataState resource={listing} />
      {listing?.data && <>
        <Grid headers={['Session', 'Ouverture', 'Clôture', 'Attendu', 'Écart', 'Détail']} empty="Aucune ouverture enregistrée." rows={listing.data.items.map(row => ({
          key: row.id, cells: [row.id, formatDay(row.opened_on), formatDay(row.closed_on), formatMoney(row.expected), formatMoney(row.difference),
            <button key="open" className={outlineClass} onClick={() => setSelected(row.id)}>Ouvrir</button>],
        }))} />
        <Paging page={page} result={listing.data} onChange={setPage} />
      </>}
    </section>
  </>;
}

function Settlements({ access, revision, open }: FinanceProps) {
  const [page, setPage] = useState(1);
  const [candidatePage, setCandidatePage] = useState(1);
  const listing = useResource<PageResult<{ id: number; effective_on: string; reference: string; gross: string; fees: string; net: string; attachment_id: number }>>('/settlements?page=' + page, revision);
  const candidates = useResource<PageResult<Movement & { remaining: string }>>('/settlement-candidates?page=' + candidatePage, revision);
  return <>
    <section className={panelClass}>
      <Heading title="Encaissements à rapprocher" />
      <DataState resource={candidates} />
      {candidates?.data && <>
        <Grid headers={['Date', 'Moyen', 'Référence', 'Restant', 'Action']} empty="Aucun versement en attente." rows={candidates.data.items.map(row => ({
          key: row.id, cells: [formatDay(row.effective_on), methods[row.method], row.reference, formatMoney(row.remaining),
            !access.paused && <button key="settle" className={outlineClass} onClick={() => open({
              title: 'Pointer la remise', path: '/settlements', note: `Montant brut restant · ${formatMoney(row.remaining)}`,
              fields: [dated(access.today, 'Date du relevé'), reference, amount('gross', 'Brut (TND)', row.remaining), amount('fees', 'Commission (TND)', '0.000'), proof],
              payload: v => ({ ...v, movement_id: row.id }),
            })}>Rapprocher</button>],
        }))} />
        <Paging page={candidatePage} result={candidates.data} onChange={setCandidatePage} />
      </>}
    </section>
    <section className={panelClass}>
      <Heading title="Remises rapprochées" />
      <DataState resource={listing} />
      {listing?.data && <>
        <Grid headers={['Date', 'Référence', 'Brut', 'Commission', 'Net', 'Pièce']} empty="Aucune remise rapprochée." rows={listing.data.items.map(row => ({
          key: row.id, cells: [formatDay(row.effective_on), row.reference, formatMoney(row.gross), formatMoney(row.fees), formatMoney(row.net), <Attachment key="proof" id={row.attachment_id} />],
        }))} />
        <Paging page={page} result={listing.data} onChange={setPage} />
      </>}
    </section>
  </>;
}

function Documents({ access, revision, open, saleId }: FinanceProps & { saleId: number | null }) {
  const [page, setPage] = useState(1);
  const listing = useResource<PageResult<Document>>('/documents?page=' + page + (saleId ? '&sale_id=' + saleId : ''), revision);
  const sale = useResource<Sale>(saleId ? '/sales/' + saleId : null, revision)?.data;
  const customer: Field = { name: 'customer_label', label: 'Nom ou raison sociale de facturation', initial: sale?.label };
  const prepare = (original?: Document) => open({
    title: original ? 'Préparer un avoir' : 'Préparer un brouillon de facture',
    path: '/documents', note: original ? `Facture d’origine · ${original.number}` : 'Le numéro et le justificatif seront rattachés après émission dans le circuit de facturation autorisé.',
    fields: [...(!saleId && !original ? [{ name: 'sale_id', label: 'ID du dossier de vente', type: 'number' as const }] : []),
      { ...customer, initial: original?.customer_label ?? customer.initial },
      ...(original ? [amount('total', 'Montant de l’avoir (TND)')] : [])],
    payload: v => ({ ...v, sale_id: original?.sale_id ?? saleId ?? Number(v.sale_id), original_id: original?.id ?? null }),
  });
  return <section className={panelClass}>
    <Heading title={sale ? `Factures et avoirs · ${sale.reference}` : 'Factures et avoirs'}>
      {!access.paused && <Action label="Nouveau brouillon" onClick={() => prepare()} />}
    </Heading>
    <DataState resource={listing} />
    {listing?.data && <>
      <Grid headers={['Document', 'Dossier', 'Client', 'Montant', 'Date d’émission', 'Action']} empty="Aucune pièce pour cette sélection." rows={listing.data.items.map(row => ({
        key: row.id, cells: [
          <div key="doc"><strong>{row.kind === 'credit' ? 'Avoir' : 'Facture'}</strong><p className="text-xs text-[#536057]">{row.number ?? (row.voided_on ? 'Brouillon abandonné' : 'Brouillon')}</p>
            {row.lines.length > 0 && <details className="mt-1 text-xs"><summary className="cursor-pointer">Lignes</summary><ul className="mt-1 space-y-1">{row.lines.map((line, index) => <li key={index}>{line.description} · {formatMoney(line.total)}</li>)}</ul></details>}
          </div>,
          row.sale_id, row.customer_label, formatMoney(row.total), formatDay(row.issued_on),
          <div key="actions" className="flex flex-wrap gap-2">
            {row.attachment_id && <Attachment id={row.attachment_id} />}
            {!access.paused && !row.issued_on && !row.voided_on && <button className={outlineClass} onClick={() => open({
              title: 'Rattacher la pièce émise', path: `/documents/${row.id}/register`,
              note: 'Recopiez les montants fiscaux de l’original lorsque la ventilation est disponible.',
              fields: [dated(access.today, 'Date d’émission'), selectField('source', 'Circuit', { el_fatoora: 'El Fatoora', external: 'Circuit externe validé' }),
                { name: 'number', label: 'Numéro de la pièce d’origine' }, proof,
                { ...amount('base', 'Base hors taxe (TND)'), optional: true },
                { ...amount('tax', 'Taxe (TND)'), optional: true },
                { ...amount('stamp', 'Timbre (TND)'), optional: true }],
              payload: ({ base, tax, stamp, ...v }) => {
                if (!base && (tax || stamp)) throw new Error('Indiquez la base hors taxe de la pièce.');
                return { ...v, tax_breakdown: base ? { lines: [{ label: 'Ventilation de l’original', base, amount: tax ?? '0.000' }], stamp: stamp ?? '0.000' } : null };
              },
            })}>Rattacher l’original</button>}
            {!access.paused && !row.issued_on && !row.voided_on && <button className={outlineClass} onClick={() => open({
              title: 'Abandonner le brouillon', path: `/documents/${row.id}/discard`, fields: [dated(access.today), reason()],
            })}>Abandonner</button>}
            {!access.paused && row.issued_on && row.kind === 'invoice' && <button className={outlineClass} onClick={() => prepare(row)}>Préparer un avoir</button>}
          </div>,
        ],
      }))} />
      <Paging page={page} result={listing.data} onChange={setPage} />
    </>}
  </section>;
}

function Reports({ access, revision, open }: FinanceProps) {
  const [page, setPage] = useState(1);
  const periods = useResource<{ month: string; closed: boolean; version: number; reason: string | null }[]>('/periods', revision);
  const exports = useResource<PageResult<{ id: number; month: string; version: number; created_at: string }>>('/exports?page=' + page, revision);
  const chooseMonth = () => open({
    title: 'Clôturer une période', path: v => `/periods/${v.month}-01/close`,
    note: 'La clôture verrouille les mouvements du mois et archive les journaux CSV.',
    fields: [{ name: 'month', label: 'Mois à clôturer', type: 'month' }, reason(true)],
    payload: v => ({ reason: v.reason }),
  });
  return <>
    <section className={panelClass}>
      <Heading title="Clôtures mensuelles">{!access.paused && <Action label="Clôturer un mois" onClick={chooseMonth} />}</Heading>
      <DataState resource={periods} />
      {periods?.data && <Grid headers={['Mois', 'État', 'Version', 'Motif', 'Action']} empty="Aucune période clôturée." rows={periods.data.map(row => ({
        key: row.month, cells: [row.month.slice(0, 7), row.closed ? 'Clôturée' : 'Rouverte', row.version, row.reason ?? '—',
          !access.paused && row.closed && <button key="reopen" className={outlineClass} onClick={() => open({
            title: 'Rouvrir la période', path: `/periods/${row.month}/reopen`, fields: [reason()],
          })}>Rouvrir</button>],
      }))} />}
    </section>
    <section className={panelClass}>
      <Heading title="Archives pour le comptable" />
      <DataState resource={exports} />
      {exports?.data && <>
        <Grid headers={['Mois', 'Version', 'Créé le', 'Téléchargement']} empty="Aucun export archivé." rows={exports.data.items.map(row => ({
          key: row.id, cells: [row.month.slice(0, 7), row.version, formatDay(row.created_at),
            <a key="download" className={outlineClass} href={`${accountingPath}/exports/${row.id}`}>Journaux CSV (.zip)</a>],
        }))} />
        <Paging page={page} result={exports.data} onChange={setPage} />
      </>}
    </section>
  </>;
}

function Settings({ access, revision, open }: FinanceProps) {
  const [page, setPage] = useState(1);
  const parameters = useResource<{ cutover: string; cash_threshold: string }>('/settings', revision);
  const users = useResource<{ id: number; full_name: string | null; email: string; role: Role | null }[]>(access.role === 'manager' ? '/roles' : null, revision);
  const logs = useResource<PageResult<{ id: number; admin_id: number; action: string; target: string; reason: string | null; created_at: string }>>('/audit?page=' + page, revision);
  return <>
    <section className={panelClass}>
      <Heading title="Configuration du restaurant" />
      <DataState resource={parameters} />
      {parameters?.data && <div className="space-y-2 text-sm">
        <p>Date de bascule · {formatDay(parameters.data.cutover)}</p>
        <p>Écart de caisse à faire valider · au-delà de {formatMoney(parameters.data.cash_threshold)}</p>
        {access.role === 'manager' && !access.paused && <button className={outlineClass} onClick={() => open({
          title: 'Modifier le seuil de caisse', path: '/settings', fields: [amount('cash_threshold', 'Seuil (TND)', parameters.data?.cash_threshold)],
        })}>Modifier le seuil</button>}
      </div>}
    </section>
    {access.role === 'manager' && <section className={panelClass}>
      <Heading title="Habilitations" />
      <DataState resource={users} />
      {users?.data && <Grid headers={['Compte', 'Rôle', 'Action']} empty="Aucun compte actif." rows={users.data.map(row => ({
        key: row.id, cells: [row.full_name ?? row.email, row.role ? roles[row.role] : 'Accès financier désactivé',
          !access.paused && row.id !== access.admin_id && <button key="role" className={outlineClass} onClick={() => open({
            title: 'Modifier le rôle financier', path: `/roles/${row.id}`, note: row.email,
            fields: [{ ...selectField('role', 'Rôle', { ...roles, remove: 'Retirer l’accès' }), initial: row.role ?? 'remove' }],
            payload: v => ({ role: v.role === 'remove' ? null : v.role }),
          })}>Modifier</button>],
      }))} />}
    </section>}
    <section className={panelClass}>
      <Heading title="Journal des opérations" />
      <DataState resource={logs} />
      {logs?.data && <>
        <Grid headers={['Date', 'Compte', 'Opération', 'Objet', 'Motif']} empty="Aucune opération." rows={logs.data.items.map(row => ({
          key: row.id, cells: [formatDay(row.created_at), row.admin_id, row.action, row.target, row.reason ?? '—'],
        }))} />
        <Paging page={page} result={logs.data} onChange={setPage} />
      </>}
    </section>
  </>;
}

function Workspace() {
  const query = useSearchParams();
  const router = useRouter();
  const order = query.get('order');
  const orderId = order && /^\d+$/.test(order) ? Number(order) : null;
  const [actionTarget, setActionTarget] = useState<HTMLDivElement | null>(null);
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState<EditorConfig | null>(null);
  const [notice, setNotice] = useState('');
  const attempts = useRef(new Map<string, string>());
  const accessResource = useResource<Access>('/access', revision);
  const access = accessResource?.data;
  const senior = !!access?.role && access.role !== 'cashier';
  const requested = query.get('vue');
  const view = tabs.find(item => item.slug === requested)?.id ?? (orderId ? 'sales' : 'summary');
  const tab = senior || ['sales','summary','cash'].includes(view) ? view : 'summary';
  const saleFilter = Number(query.get('vente')) || null;
  const choose = (id: Tab, saleId?: number) => {
    setNotice('');
    const params = new URLSearchParams();
    if (id !== 'summary') params.set('vue', tabs.find(item => item.id === id)!.slug);
    if (saleId) params.set('vente', String(saleId));
    router.push('/admin/comptabilite' + (params.size ? '?' + params : ''));
  };
  const documents = (id: number) => choose('documents', id);
  const custom = useResource<Record<string, string>>(senior && ['summary','expenses','journal','management'].includes(tab) ? '/expense-categories' : null, revision);
  const options = { ...custom?.data, ...categories, marketing: 'Marketing et publicité', hosting: 'Hébergement et abonnements', waste: 'Pertes et gaspillage' };
  const props = access ? { revision, access, open: setEditor } : null;
  const refresh = () => setRevision(value => value + 1);
  const advanced = tabs.filter(item => !['summary', 'cash', 'documents'].includes(item.id));
  const currentTool = advanced.find(item => item.id === tab);
  const canAdd = tab === 'summary' && access?.role && !access.paused;

  return <main className={`service-screen ${dashboard.dashboard} ${styles.finance}`}>
    <div className={dashboard.heading}>
      <div>
        <h1>Comptabilité</h1>
        {access?.role && <div className={dashboard.subtitle}>
          <span>{roles[access.role]} · Dinar tunisien (TND)</span>
          {accessResource?.updated && <span>· Actualisé à {time.format(accessResource.updated)}</span>}
        </div>}
      </div>
      <div className={styles.actions}>
        {canAdd && <div ref={setActionTarget} className={styles.create} />}
        <button className={dashboard.refresh} aria-label="Actualiser" title="Actualiser" disabled={!accessResource || accessResource.loading} onClick={refresh}>
          <RefreshCw size={17} aria-hidden className={!accessResource || accessResource.loading ? 'motion-safe:animate-spin' : ''} />
        </button>
      </div>
    </div>
    <DataState resource={accessResource} />
    {access && !access.role && <section className={panelClass}>
      <Heading title={access.enabled ? 'Habilitation requise' : 'Module à activer'} />
      <p className="text-sm text-[#536057]">{access.enabled ? 'Demandez au gérant de vous attribuer un rôle financier.' : 'Un gérant et une date de reprise doivent être configurés avant la première utilisation.'}</p>
    </section>}
    {props && access?.role && <>
      {access.paused && <p role="status" className="rounded-xl bg-[#FFF2DA] px-4 py-3 text-sm font-medium text-[#6D4A12]">Comptabilité en consultation. Les saisies sont suspendues.</p>}
      <nav aria-label="Vues comptables" className={styles.nav}>
        {tabs.filter(item => ['summary', 'cash', 'documents'].includes(item.id) && (senior || item.id !== 'documents')).map(({id,label,Icon}) =>
          <button key={id} type="button" aria-current={id === tab ? 'page' : undefined} onClick={() => choose(id)}>
            <Icon size={16} aria-hidden />{label}
          </button>)}
        {senior && <label className={dashboard.select} data-active={!!currentTool}>
          <Settings2 size={16} aria-hidden />
          <select aria-label="Outils avancés" value={currentTool?.id ?? ''} onChange={e => choose(e.target.value as Tab)}>
            <option value="" disabled>Outils avancés</option>
            {advanced.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
          <ChevronDown size={14} aria-hidden />
        </label>}
        {!senior && tab === 'sales' && <button aria-current="page" onClick={() => choose('sales')}>Ventes</button>}
      </nav>
      {notice && <p role="status" className="rounded-xl bg-[#E8F1E8] px-4 py-3 text-sm font-medium">{notice}</p>}
      {custom?.error && <DataState resource={custom} />}
      {tab === 'summary' && <>
        <Management today={access.today} revision={revision} compact cashier={!senior} categories={options} help={<details className={styles.help}>
          <summary aria-label="Comment ça marche ?"><CircleHelp size={16} aria-hidden /><span>Comment ça marche ?</span></summary>
          <p>Pour une commande existante, utilisez <Link href="/admin/commandes">Encaisser dans Commandes</Link>. Pour une vente au comptoir, choisissez « Ajouter une vente ». Pour les espèces, <button onClick={() => choose('cash')}>ouvrez la caisse</button> avant le paiement.</p>
          {senior && <p>La différence correspond à l’argent reçu moins l’argent payé, commissions incluses. Elle est distincte du solde en caisse et du bénéfice comptable.</p>}
        </details>} />
        <div className={styles.recentHead}><h2>Activité récente</h2><span>Toutes périodes confondues</span></div>
        <div className={senior ? styles.activity : ''}>
          <Sales {...props} compact actionTarget={actionTarget} orderId={null} showAll={() => choose('sales')} documents={documents} />
          {senior && <Expenses {...props} options={options} compact actionTarget={actionTarget} showAll={() => choose('expenses')} />}
        </div>
      </>}
      {(tab === 'management' || tab === 'journal') && senior && <Management key={tab} today={access.today} revision={revision} journal={tab === 'journal'} categories={options} />}
      {tab === 'sales' && <Sales {...props} key={orderId ?? 'all'} orderId={orderId} clearOrder={() => choose('sales')} documents={documents} />}
      {tab === 'expenses' && senior && <Expenses {...props} options={options} />}
      {tab === 'cash' && <CashView {...props} />}
      {tab === 'settlements' && senior && <Settlements {...props} />}
      {tab === 'documents' && senior && <Documents {...props} key={saleFilter ?? 'all'} saleId={saleFilter} />}
      {tab === 'reports' && senior && <Reports {...props} />}
      {tab === 'settings' && senior && <Settings {...props} />}
    </>}
    {editor && <Editor config={editor} attempts={attempts.current} close={() => setEditor(null)} saved={() => {
      setEditor(null); setNotice('Opération enregistrée.'); refresh();
    }} />}
  </main>;
}

export default function AccountingPage() {
  return <Suspense fallback={<p role="status" className="p-6 text-sm">Chargement de la comptabilité…</p>}><Workspace /></Suspense>;
}
