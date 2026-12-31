import { useState, type CSSProperties } from 'react';
import { ArrowDownLeft, ArrowUpRight, Banknote, ChevronDown, ChartNoAxesCombined, CreditCard, Landmark, Smartphone, Truck, Wallet } from 'lucide-react';
import { formatDay, formatMoney, methods } from '@/lib/accounting';
import { groupedTimeline, timeline, type Flow, type Range } from '@/lib/accounting-period';
import dashboard from '../dashboard/dashboard.module.css';
import styles from './finance.module.css';

export type Summary = { sales: string; receipts: string; by_method: Record<string, string> };
export type Report = Summary & {
  expenses_paid: string; result: string; balance: string; receivable: string; margin: string | null;
  series: Flow[]; categories: { category: string; expenses: string }[];
};
const flows = {
  receipts: { label: 'Argent reçu', icon: ArrowDownLeft, color: '#207357', tint: '#e6f4ed', note: 'Encaissements nets' },
  expenses: { label: 'Argent payé', icon: ArrowUpRight, color: '#ae7023', tint: '#fcf1dc', note: 'Commissions incluses' },
  result: { label: 'Différence', icon: ChartNoAxesCombined, color: '#76558e', tint: '#f4eefa', note: 'Reçu moins payé' },
};
type Key = keyof typeof flows;
type Mode = Key | 'cash' | 'comparison';
const flowKeys = Object.keys(flows) as Key[];
const amount = (data: Report, key: Key) => key === 'expenses' ? data.expenses_paid : data[key];
const axisFormat = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 3 });
const tickDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const tickMonth = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' });

function Spark({ rows, field }: { rows: ReturnType<typeof timeline>; field: Key }) {
  const values = rows.map(({ row }) => row ? Number(row[field]) : 0);
  const high = Math.max(...values, 0);
  const low = Math.min(...values, 0);
  if (values.length < 2 || high === low) return null;
  const points = values.map((value, i) => [100 * i / (values.length - 1), 23 - 20 * (value - low) / (high - low)].join(','));
  return <svg className={dashboard.spark} viewBox="0 0 100 26" preserveAspectRatio="none" aria-hidden>
    <polyline points={points.join(' ')} stroke="currentColor" fill="none" strokeWidth="1.7" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
  </svg>;
}

type Point = { label: string; tick: string; values?: string[] };

function Plot({ points, fields }: { points: Point[]; fields: Key[] }) {
  const [cursor, setCursor] = useState<number | null>(null);
  const values = points.flatMap(p => p.values?.map(Number) ?? []);
  if (!values.some(v => v !== 0)) return <p className={dashboard.empty}>
    {values.length ? 'Aucun flux net pour cette sélection.' : 'Aucun mouvement sur cette période.'}
  </p>;
  // Only scale drawing coordinates here. Labels and totals come from the report.
  const high = Math.max(0, ...values);
  const low = Math.min(0, ...values);
  const unit = Math.max(.001, 10 ** Math.floor(Math.log10((high - low) / 4)));
  const step = Math.ceil((high - low) / (4 * unit)) * unit;
  const top = Math.ceil(high / step);
  const bottom = Math.floor(low / step);
  const y = (value: number) => (top - value / step) * 100 / (top - bottom);
  const x = (i: number) => (i + .5) * 100 / points.length;
  const last = points.length - 1;
  const index = Math.min(last, cursor ?? last);
  const selected = points[index];
  const text = (point: Point) => point.label + ' · ' + (point.values?.map((v, i) => flows[fields[i]].label + ' ' + formatMoney(v)).join(' · ') ?? 'Aucun mouvement');
  const tickCount = Math.min(7, points.length);
  return <div className={styles.plot}>
    {Array.from({ length: top - bottom + 1 }, (_, i) => <div key={i} className={dashboard.gridLine} style={{ top: y((top - i) * step) + '%' }} data-zero={i === top}>
      <span>{axisFormat.format((top - i) * step)}</span>
    </div>)}
    <svg aria-hidden width="100%" height="100%" viewBox="0 0 600 200" preserveAspectRatio="none">
      {fields.map((field, j) => {
        const color = flows[field].color;
        if (points.length > 31) return <polyline key={field} fill="none" stroke={color} strokeWidth="2" strokeDasharray={j ? '5 3' : undefined}
          vectorEffect="non-scaling-stroke" strokeLinejoin="round"
          points={points.map((p, i) => x(i) * 6 + ',' + y(p.values ? Number(p.values[j]) : 0) * 2).join(' ')} />;
        const width = Math.min(70, 405 / points.length / fields.length);
        return <g key={field} fill={color}>{points.map((point, i) => {
          if (!point.values) return null;
          const value = Number(point.values[j]);
          return <rect key={i} x={x(i) * 6 + (j - fields.length / 2) * width * 1.12 + width * .06}
            y={2 * Math.min(y(value), y(0))} width={width} height={2 * Math.abs(y(0) - y(value))}
            rx={Math.min(4, width / 4)} opacity={cursor === null || i === index ? 1 : .62} />;
        })}</g>;
      })}
    </svg>
    <div className={styles.ticks} aria-hidden>{Array.from({ length: tickCount }, (_, n) => {
      const i = Math.round(n * last / Math.max(1, tickCount - 1));
      return <span key={i} style={{ left: x(i) + '%' }}>{points[i].tick}</span>;
    })}</div>
    {cursor !== null && <div className={styles.tooltip} aria-hidden style={{ left: x(index) + '%', transform: 'translateX(-' + x(index) + '%)' }}>
      <b>{selected.label}</b>
      {selected.values?.map((v, j) => <span key={j}>{flows[fields[j]].label} <strong>{formatMoney(v)}</strong></span>) ?? 'Aucun mouvement'}
    </div>}
    <input type="range" min={0} max={last} value={index} className={dashboard.scrubber}
      aria-label="Explorer les montants avec les flèches" aria-valuetext={text(selected)}
      onFocus={() => setCursor(index)} onBlur={() => setCursor(null)}
      onChange={e => setCursor(Number(e.currentTarget.value))}
      onPointerMove={e => {
        const rect = e.currentTarget.getBoundingClientRect();
        setCursor(Math.max(0, Math.min(last, Math.floor((e.clientX - rect.left) * points.length / rect.width))));
      }}
      onPointerLeave={e => { if (e.pointerType === 'mouse') setCursor(null); }}
      onClick={e => setCursor(Number(e.currentTarget.value))} onKeyDown={e => { if (e.key === 'Escape') setCursor(null); }} />
    <ul className="sr-only">{points.map(point => <li key={point.label}>{text(point)}</li>)}</ul>
  </div>;
}

const icons = { cash: Banknote, bank: Landmark, online: Smartphone, card: CreditCard, courier: Truck };

export function Breakdown({ summary, report, categories = {} }: { summary: Summary; report?: Report; categories?: Record<string, string> }) {
  const [expenses, setExpenses] = useState(false);
  const rows = expenses && report
    ? report.categories.map(row => ({ label: categories[row.category] ?? row.category, total: row.expenses, Icon: Wallet }))
    : Object.entries(summary.by_method).map(([key, total]) => ({ label: methods[key as keyof typeof methods] ?? key, total, Icon: icons[key as keyof typeof icons] ?? Wallet }));
  rows.sort((a, b) => Math.abs(Number(b.total)) - Math.abs(Number(a.total)));
  const max = Math.max(...rows.map(r => Math.abs(Number(r.total))));
  return <section className={`${dashboard.ranking} ${styles.breakdown}`}>
    <div className={dashboard.sectionHead}>
      <h2>Répartition</h2>
      {report && <label className={dashboard.select}>
        <select aria-label="Répartition" value={expenses ? 'expenses' : 'receipts'} onChange={e => setExpenses(e.target.value === 'expenses')}>
          <option value="receipts">Argent reçu</option><option value="expenses">Argent payé</option>
        </select><ChevronDown size={14} aria-hidden />
      </label>}
    </div>
    <p>{expenses ? 'Par catégorie de dépense' : 'Par moyen de paiement'}</p>
    {!rows.length ? <div className={dashboard.empty}>{expenses ? 'Aucune dépense payée' : 'Aucun encaissement'} sur cette période.</div> :
      <ul>{rows.map(({ label, total, Icon }) => <li key={label}>
        <i data-paid={expenses}><Icon size={16} aria-hidden /></i>
        <div><span>{label}</span><strong className={Number(total) < 0 ? styles.negative : ''}>{formatMoney(total)}</strong>
          <div className={dashboard.bar} aria-hidden><span style={{ width: (max ? Math.abs(Number(total)) / max * 100 : 0) + '%', background: Number(total) < 0 ? '#b44c2c' : expenses ? '#bc843c' : '#378464' }} /></div>
        </div>
      </li>)}</ul>}
  </section>;
}

export function Analytics({ report, previous, range, categories }: {
  report: Report; previous?: Report; range: Range; categories: Record<string, string>;
}) {
  const [mode, setMode] = useState<Mode>('cash');
  const comparison = mode === 'comparison' ? previous : undefined;
  const active = mode === 'comparison' && !previous ? 'cash' : mode;
  const fields: Key[] = active === 'cash' || active === 'comparison' ? ['receipts', 'expenses'] : [active];
  const [daily, setDaily] = useState(false);
  const days = timeline(range, report.series);
  const step = daily || days.length <= 31 ? 'day' : days.length <= 92 ? 'week' : 'month';
  const rows = groupedTimeline(days, step);
  const points: Point[] = comparison
    ? [comparison, report].map((data, i) => ({ label: i ? 'Période sélectionnée' : 'Période précédente', tick: i ? 'Sélection' : 'Précédente', values: [data.receipts, data.expenses_paid] }))
    : rows.map(({ day, end, row }) => ({
        label: day === end ? formatDay(day) : formatDay(day) + ' – ' + formatDay(end),
        tick: (step === 'month' ? tickMonth : tickDate).format(new Date(day)),
        values: row && fields.map(field => row[field]),
      }));
  return <>
    <section className={styles.metrics} aria-label="Indicateurs de la période">
      {flowKeys.map(key => {
        const { label, icon: Icon, color, tint, note } = flows[key];
        const value = amount(report, key);
        return <button type="button" key={key} aria-pressed={active === key} className={dashboard.metric}
          style={{ '--accent': color, '--tint': tint } as CSSProperties} onClick={() => setMode(active === key ? 'cash' : key)}>
          <span className={dashboard.metricTitle}><i><Icon size={18} aria-hidden /></i>{label}</span>
          <strong className={Number(value) < 0 ? styles.negative : ''}>{formatMoney(value).replace(' TND', '')} <small>TND</small></strong>
          <span className={dashboard.trend}><span>{previous ? 'Avant · ' + formatMoney(amount(previous, key)) : note}</span><Spark rows={rows} field={key} /></span>
        </button>;
      })}
    </section>
    <div className={dashboard.analysis}>
      <section className={dashboard.chart}>
        <div className={dashboard.sectionHead}>
          <h2>Flux de la période</h2>
          <label className={dashboard.select}>
            <select aria-label="Graphique" value={active} onChange={e => setMode(e.target.value as Mode)}>
              <option value="cash">Entrées et sorties</option>
              {flowKeys.map(key => <option key={key} value={key}>{flows[key].label}</option>)}
              {previous && <option value="comparison">Comparaison</option>}
            </select>
            <ChevronDown size={14} aria-hidden />
          </label>
        </div>
        <div className={styles.legend}>{fields.map(field => <span key={field}><i style={{ background: flows[field].color }} />{flows[field].label}</span>)}<span>TND</span></div>
        <Plot key={active + step + range.start + range.end} points={points} fields={fields} />
        {days.length > 31 && !comparison && <label className={styles.granularity}>
          <input type="checkbox" checked={daily} onChange={e => setDaily(e.target.checked)} />
          Détail par jour {daily ? '' : step === 'week' ? '· Vue par semaine' : '· Vue par mois'}
        </label>}
      </section>
      <Breakdown summary={report} report={report} categories={categories} />
    </div>
  </>;
}
