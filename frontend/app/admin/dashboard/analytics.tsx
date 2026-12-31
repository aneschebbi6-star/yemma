import { useId, useState, type CSSProperties } from 'react';
import { ArrowDownRight, ArrowUpRight, ChevronDown, Info, Package, ShoppingBag, ShoppingBasket, Wallet } from 'lucide-react';
import { type DashboardMetric, type dashboardReport } from '@/lib/admin-dashboard';
import styles from './dashboard.module.css';

type Report = ReturnType<typeof dashboardReport>;
const metrics = {
  amount: { label: 'Montant commandé', icon: Wallet, color: '#BC843C', tint: '#FCF1DC' },
  orders: { label: 'Commandes', icon: ShoppingBag, color: '#22745D', tint: '#E6F4ED' },
  average: { label: 'Panier moyen', icon: ShoppingBasket, color: '#815D98', tint: '#F4EEFA' },
  items: { label: 'Articles commandés', icon: Package, color: '#B44C2C', tint: '#FCEDE6' },
};
const keys = Object.keys(metrics) as DashboardMetric[];
const number = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 });
const date = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const day = (key: string) => date.format(new Date(key));
const money = (metric: DashboardMetric) => metric === 'amount' || metric === 'average';
export const formatAmount = (value: number) => number.format(value) + ' DT';

function Change({ value, previous }: { value: number; previous: number }) {
  if (!previous) return <span>{value ? 'Sans référence' : 'Stable'}</span>;
  const growth = (value / previous - 1) * 100;
  if (Math.abs(growth) < 0.05) return <span>Stable</span>;
  const Icon = growth > 0 ? ArrowUpRight : ArrowDownRight;
  return <span className={growth > 0 ? 'text-[#197355]' : 'text-yemma-terracotta'}>
    <Icon size={15} aria-hidden /><span className="sr-only">{growth > 0 ? 'Hausse de' : 'Baisse de'}</span>
    {Math.abs(growth).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %
  </span>;
}

// Horizontal tangents at extrema prevent the area from going below zero.
function curve(values: number[], max: number) {
  const step = 600 / (values.length - 1);
  const y = (i: number) => 200 - 196 * values[i] / max;
  let path = 'M0 ' + y(0);
  for (let i = 1; i < values.length; i++) {
    const x = step * i;
    path += ` C${x - step * .6} ${y(i - 1)} ${x - step * .4} ${y(i)} ${x} ${y(i)}`;
  }
  return path;
}

function Lines({ values, previous, max }: { values: number[]; previous?: number[]; max: number }) {
  const id = useId().replace(/:/g, '');
  const path = curve(values, max);
  return (
    <svg aria-hidden viewBox="0 0 600 200" preserveAspectRatio="none" width="100%" height="100%" overflow="visible">
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="currentColor" stopOpacity=".26" /><stop offset="100%" stopColor="currentColor" stopOpacity=".015" />
      </linearGradient></defs>
      <path d={path + ' L600 200 H0 Z'} fill={`url(#${id})`} />
      {previous && <path d={curve(previous, max)} vectorEffect="non-scaling-stroke" stroke="#99A39C" strokeWidth="1.6" strokeDasharray="4 5" fill="none" />}
      <path d={path} vectorEffect="non-scaling-stroke" stroke="currentColor" strokeWidth={previous ? 2.8 : 1.8} strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function Metrics({ report, metric, onSelect }: { report: Report; metric: DashboardMetric; onSelect: (key: DashboardMetric) => void }) {
  return <section className={styles.metrics} aria-label="Indicateurs de la période">
    {keys.map(key => {
      const { color, tint, label, icon: Icon } = metrics[key];
      const values = report.current.series.map(row => row[key]);
      const total = report.current.totals[key];
      return <button key={key} type="button" className={styles.metric} aria-pressed={key === metric}
        style={{ '--accent': color, '--tint': tint } as CSSProperties} onClick={() => onSelect(key)}>
        <span className={styles.metricTitle}><i><Icon size={17} aria-hidden /></i>{label}</span>
        <strong>{number.format(total)}{money(key) && <small> DT</small>}</strong>
        <span className={styles.trend}>
          <Change value={total} previous={report.previous.totals[key]} />
          <span className={styles.spark}><Lines values={values} max={Math.max(1, ...values)} /></span>
        </span>
      </button>;
    })}
  </section>;
}

export function Trend({ report, metric, onSelect }: { report: Report; metric: DashboardMetric; onSelect: (key: DashboardMetric) => void }) {
  const [cursor, setCursor] = useState<number | null>(null);
  const { series } = report.current;
  const previous = report.previous.series;
  const values = series.map(row => row[metric]);
  const past = previous.map(row => row[metric]);
  const last = values.length - 1;
  const peak = Math.max(...values, ...past);
  const unit = Math.pow(10, Math.floor(Math.log10(Math.max(1, peak) / 4)));
  const step = Math.max(money(metric) ? .25 : 1, Math.ceil(peak / 4 / unit) * unit);
  const max = step * 4;
  const index = Math.min(cursor ?? last, last);
  const x = index * 100 / last;
  const format = (value: number) => money(metric) ? formatAmount(value) : number.format(value);
  const point = (rows: typeof series) => day(rows[index].date) + ' · ' + format(rows[index][metric]);
  return <section className={styles.chart} style={{ '--accent': metrics[metric].color } as CSSProperties}>
    <div className={styles.sectionHead}>
      <h2>Évolution des commandes</h2>
      <label className={styles.select}>
        <select aria-label="Indicateur du graphique" value={metric} onChange={e => onSelect(e.target.value as DashboardMetric)}>
          {keys.map(key => <option key={key} value={key}>{metrics[key].label}</option>)}
        </select><ChevronDown size={14} aria-hidden />
      </label>
    </div>
    <div className={styles.legend}>
      <span>Période actuelle</span><span>Période précédente</span>
      <details><summary aria-label="Calcul des indicateurs"><Info size={15} /></summary>
        <p>Du {day(series[0].date)} au {day(series[last].date)} par rapport à la période du {day(previous[0].date)} au {day(previous[last].date)}. Les dates de création suivent l’heure de Tunis.
          Les montants incluent les frais de livraison et les commandes en attente. Les annulations, refus et remboursements sont exclus. Pour les encaissements, consultez la comptabilité.</p>
      </details>
    </div>
    <div className={styles.plot}>
      {[4, 3, 2, 1, 0].map(tick => <div key={tick} className={styles.gridLine} style={{ top: (100 - tick * 24.5) + '%' }}>
        <span>{number.format(tick * step)}</span>
      </div>)}
      <Lines values={values} previous={past} max={max} />
      <div className={styles.axis}>
        {Array.from({ length: 7 }, (_, i) => {
          const position = Math.round(i * last / 6);
          return <span key={i} style={{ left: (position * 100 / last) + '%' }}>{day(series[position].date)}</span>;
        })}
      </div>
      {peak > 0 ? <>
        {cursor !== null && <div className={styles.marker} style={{ left: x + '%' }}>
          <div className={styles.tooltip} style={{ transform: x > 50 ? 'translateX(-100%)' : undefined }}>
            <b>{point(series)}</b><span>{point(previous)}</span>
          </div>
        </div>}
        <span className={styles.dot} style={{ left: x + '%', top: (100 - 98 * values[index] / max) + '%' }} />
        <input type="range" className={styles.scrubber} min={0} max={last} value={index}
          aria-label={metrics[metric].label + ' par jour'} aria-valuetext={point(series) + ', période précédente ' + point(previous)}
          onFocus={() => setCursor(index)} onBlur={() => setCursor(null)}
          onPointerMove={e => {
            const bounds = e.currentTarget.getBoundingClientRect();
            setCursor(Math.max(0, Math.round((e.clientX - bounds.left) / bounds.width * last)));
          }}
          onPointerLeave={e => { if (e.pointerType === 'mouse') setCursor(null); }}
          onChange={e => setCursor(Number(e.target.value))} />
      </> : <p className={styles.noActivity}>Aucune commande sur les deux périodes</p>}
    </div>
  </section>;
}
