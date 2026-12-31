'use client';

import { useState } from 'react';
import { CalendarDays, ChevronDown, Download } from 'lucide-react';
import { accountingPath, formatDay, formatMoney, methods, movementLabels, type PageResult } from '@/lib/accounting';
import { bounds, periods, previousRange, rangeError, type Period, type Range } from '@/lib/accounting-period';
import { DataState, Grid, inputClass, outlineClass, Paging, panelClass, useResource } from './ui';
import { Analytics, Breakdown, type Report, type Summary } from './charts';
import dashboard from '../dashboard/dashboard.module.css';
import styles from './finance.module.css';

type Entry = { id: number; day: string; kind: string; reference: string; category: string; method: keyof typeof methods; amount: string; balance: string };
type Props = {
  today: string; revision: number; categories: Record<string, string>;
  help?: React.ReactNode; journal?: boolean; compact?: boolean; cashier?: boolean;
};
const shortcuts = { day: 'Aujourd’hui', last7: '7 derniers jours', week: 'Cette semaine', month: 'Ce mois', custom: 'Personnalisée' };
const describe = ({ start, end }: Range) => start === end ? formatDay(start) : formatDay(start) + ' – ' + formatDay(end);

function Figures({ rows }: { rows: [string, string, string?][] }) {
  return <dl className={styles.figures}>{rows.map(([label, value, prior]) => <div key={label}>
    <dt>{label}</dt><dd>{value}</dd>{prior && <dd>Avant · {prior}</dd>}
  </div>)}</dl>;
}

export default function Management({ today, revision, journal, compact, cashier, categories, help }: Props) {
  const [period, setPeriod] = useState<Period>(compact ? 'last7' : 'month');
  const [anchor, setAnchor] = useState(today);
  const [custom, setCustom] = useState({ start: today, end: today });
  const [page, setPage] = useState(1);
  const [compare, setCompare] = useState(false);
  const range = period === 'custom' ? custom : bounds(compact ? today : anchor, period, compact);
  const error = rangeError(range);
  const query = new URLSearchParams(range).toString();
  const report = useResource<Report>(!journal && !cashier && !error ? '/management?' + query : null, revision);
  const summary = useResource<Summary>(cashier && !error ? '/summary?' + query : null, revision);
  const prior = compare && !error ? previousRange(range, period) : null;
  const previous = useResource<Report>(prior ? '/management?' + new URLSearchParams(prior) : null, revision);
  const listing = useResource<PageResult<Entry>>(journal && !error ? '/journal?' + query + '&page=' + page : null, revision);
  const data = report?.data;
  const before = previous?.data;
  const margin = (value: string | null) => value === null ? '—' : value.replace('.', ',') + ' %';
  return <>
    {!compact && <div className={styles.reportHead}>
      <h2>{journal ? 'Journal des mouvements' : 'Rapport de gestion'}</h2>
      {data && <div className="flex flex-wrap gap-2">{['pdf', 'xlsx', 'csv'].map(kind => <a key={kind} className={outlineClass} href={accountingPath + '/management/export/' + kind + '?' + query}>
        <Download size={15} aria-hidden />{kind === 'xlsx' ? 'Excel' : kind.toUpperCase()}
      </a>)}</div>}
    </div>}
    <div className={styles.period}>
      <label className={dashboard.select}>
        <CalendarDays size={16} aria-hidden />
        <select aria-label="Période" value={period} onChange={e => {
          if (e.target.value === 'custom' && !error) setCustom(range);
          setPeriod(e.target.value as Period); setPage(1);
        }}>
          {Object.entries(compact ? shortcuts : periods).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <ChevronDown size={14} aria-hidden />
      </label>
      {period === 'custom' ? (['start','end'] as const).map(key => <label key={key}>{key === 'start' ? 'Du' : 'Au'}
        <input type="date" className={inputClass} value={custom[key]} onChange={e => { setCustom({ ...custom, [key]: e.target.value }); setPage(1); }} />
      </label>) : !compact && <label>Date de référence<input type="date" className={inputClass} value={anchor} onChange={e => { setAnchor(e.target.value); setPage(1); }} /></label>}
      {!error && <span>{period !== 'custom' && describe(range) + ' · '}Tunis</span>}
      {help}
      {!compact && !journal && <label className={styles.compare}><input type="checkbox" checked={compare} onChange={e => setCompare(e.target.checked)} /> Comparer à la période précédente</label>}
    </div>
    {error ? <p role="alert" className={styles.error}>{error}</p> : <DataState resource={journal ? listing : cashier ? summary : report} />}
    {prior && <><p className={dashboard.subtitle}>Période précédente · {describe(prior)}</p><DataState resource={previous} /></>}
    {summary?.data && <>
      <Figures rows={[['Ventes réalisées', formatMoney(summary.data.sales)], ['Encaissements nets', formatMoney(summary.data.receipts)]]} />
      <Breakdown summary={summary.data} />
    </>}
    {listing?.data && <section className={panelClass}>
      <Grid headers={['Date', 'Opération', 'Référence', 'Catégorie', 'Mode', 'Montant signé', 'Trésorerie cumulée']} empty="Aucun mouvement sur cette période." rows={listing.data.items.map(row => ({
        key: row.kind + row.id, cells: [formatDay(row.day), movementLabels[row.kind] ?? 'Remise rapprochée', row.reference, categories[row.category] ?? row.category, methods[row.method], formatMoney(row.amount), formatMoney(row.balance)],
      }))} />
      <Paging page={page} result={listing.data} onChange={setPage} />
    </section>}
    {data && <>
      <Analytics report={data} previous={before} range={range} categories={categories} />
      {!compact && <>
        <Figures rows={[
          ['Chiffre d’affaires', formatMoney(data.sales), before && formatMoney(before.sales)],
          ['Trésorerie suivie', formatMoney(data.balance), before && formatMoney(before.balance)],
          ['Reste à encaisser', formatMoney(data.receivable), before && formatMoney(before.receivable)],
          ['Marge de gestion', margin(data.margin), before && margin(before.margin)],
        ]} />
        <p className={dashboard.subtitle}>La différence correspond aux flux encaissés moins les dépenses payées, commissions incluses. La trésorerie suivie démarre au premier fonds de caisse enregistré.</p>
      </>}
    </>}
  </>;
}
