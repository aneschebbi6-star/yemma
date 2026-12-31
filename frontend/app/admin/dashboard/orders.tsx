import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, ChevronRight, UtensilsCrossed } from 'lucide-react';
import { API_ORIGIN } from '@/lib/api';
import { orderMode, serviceDeadline, TUNIS_TIMEZONE, type DashboardOrder, type RankedProduct } from '@/lib/admin-dashboard';
import type { AdminProduct } from '@/types';
import { formatAmount } from './analytics';
import styles from './dashboard.module.css';

const statuses: Record<string, [string, string, string?]> = {
  pending: ['En attente', 'gold', 'Confirmer la commande'],
  confirmed: ['Confirmée', 'green', 'Commencer la préparation'],
  preparing: ['En préparation', 'gold', 'Marquer prête'],
  ready: ['Prête', 'green', 'Organiser la remise'],
  delivering: ['En livraison', 'blue', 'Confirmer la livraison'],
  delivered: ['Livrée', 'green'],
  cancelled: ['Annulée', 'red'],
  refused: ['Refusée', 'red'],
};

const shortDate = new Intl.DateTimeFormat('fr-FR', { timeZone: TUNIS_TIMEZONE, day: 'numeric', month: 'short' });
const time = new Intl.DateTimeFormat('fr-FR', { timeZone: TUNIS_TIMEZONE, hour: '2-digit', minute: '2-digit' });
function formatDate(value: string | null) {
  if (!value) return 'Date à confirmer';
  const date = new Date(value);
  return shortDate.format(date) + (value.length > 10 ? ' · ' + time.format(date) : '');
}

export function ProductPhoto({ product }: { product?: AdminProduct }) {
  const [broken, setBroken] = useState(false);
  const image = product?.images.find(item => item.is_main) ?? product?.images[0];
  const url = image?.image_url;
  return <span className={styles.photo}>
    {url && !broken ? <img src={url.startsWith('/media/') ? API_ORIGIN + url : url} alt="" onError={() => setBroken(true)} />
      : <UtensilsCrossed size={19} aria-hidden />}
  </span>;
}

export function ProductRanking({ best, products }: { best: RankedProduct[]; products: AdminProduct[] }) {
  return <section className={styles.ranking}>
    <div className={styles.sectionHead}>
      <h2>Meilleures ventes</h2>
      <Link href="/admin/produits" aria-label="Ouvrir le catalogue"><ArrowRight size={19} /></Link>
    </div>
    {best.length ? <ol>{best.map(item => {
      const product = products.find(p => p.id === item.id);
      return <li key={item.id ?? item.name}>
        <ProductPhoto product={product} />
        <div className="min-w-0">
          <p className="truncate font-bold" title={item.name}>{item.name}</p>
          <div className={styles.bar}><span style={{ width: (item.quantity / best[0].quantity * 100) + '%' }} /></div>
        </div>
        <span className="whitespace-nowrap font-semibold">{item.quantity} <small>unité{item.quantity > 1 ? 's' : ''}</small></span>
      </li>;
    })}</ol> : <p className={styles.empty}>Aucun article commandé sur cette période.</p>}
  </section>;
}

export function OrderList({ recent, priority, finance, active, onChange }: {
  recent: DashboardOrder[]; priority: DashboardOrder[]; finance: boolean; active: boolean; onChange: (value: boolean) => void;
}) {
  const rows = active ? priority.slice(0, 6) : recent;
  const late = priority.filter(order => serviceDeadline(order.desired_date) === 'En retard').length;
  return <section className={styles.orderPanel} id="commandes">
    <div className={styles.sectionHead}>
      <div className={styles.switcher}>
        <button type="button" aria-pressed={!active} onClick={() => onChange(false)}>Commandes récentes</button>
        <button type="button" aria-pressed={active} onClick={() => onChange(true)}>À traiter
          <span data-urgent={late > 0}>{priority.length}</span>
        </button>
      </div>
      <Link href="/admin/commandes">Voir tout <ArrowRight size={15} aria-hidden /></Link>
    </div>
    {active && <p className={styles.priorityNote}>Toutes périodes et tous modes de service · Par échéance {late > 0 && <b> · {late} en retard</b>}</p>}
    {rows.length ? <div>
      <div className={styles.columns} aria-hidden>
        <span>Commande</span><span>Client</span><span>Service</span><span>{active ? 'Échéance' : 'Création'}</span><span>Montant</span><span>Statut</span>
      </div>
      {rows.map(order => {
        const [label, tone, action] = statuses[order.status] ?? [order.status, 'blue'];
        const deadline = active && serviceDeadline(order.desired_date);
        const name = order.customer?.name || 'Client';
        const mode = orderMode(order);
        return <Link className={styles.order} key={order.id} href={`/admin/commandes?order=${encodeURIComponent(order.order_number)}`}>
          <strong>{order.order_number}</strong>
          <span className={styles.client}>
            <i aria-hidden>{name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}</i>
            <span className="truncate">{name}</span>
          </span>
          <span className={styles.service}>{mode === 'pickup' ? 'Retrait' : mode === 'delivery' ? 'Livraison' : 'Non précisé'}
            {order.zone_name && <small>{order.zone_name}</small>}</span>
          <span className={styles.date}>{formatDate(active ? order.desired_date : order.created_at)}
            {deadline && <small data-urgent={deadline === 'En retard'}>{deadline}</small>}</span>
          <span className={styles.amount}>{formatAmount(order.total)}
            {finance && order.finance_remaining != null && <small>Reste à encaisser · {formatAmount(Number(order.finance_remaining))}</small>}
          </span>
          <span className={styles.status}><span data-tone={tone}>{label}</span>{active && <small>{action}</small>}</span>
          <ChevronRight size={15} aria-hidden />
        </Link>;
      })}
    </div> : <p className={styles.empty}>{active ? 'Toutes les commandes sont à jour' : 'Aucune commande pour cette sélection.'}</p>}
  </section>;
}
