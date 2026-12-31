import { AdminProduct } from '@/types';

export const TUNIS_TIMEZONE = 'Africa/Tunis';

export const ACTIONABLE_ORDER_STATUSES = new Set([
  'pending',
  'confirmed',
  'preparing',
  'ready',
  'delivering',
]);

export type DueDateBucket = 'overdue' | 'today' | 'upcoming' | 'unconfirmed';
export type ProductAvailabilityStatus = 'available' | 'out_of_stock' | 'unavailable' | 'hidden';

const tunisDayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TUNIS_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function getTunisDayKey(value: Date | string): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  return tunisDayFormatter.format(date);
}

export function classifyDueDate(
  desiredDate: string | null | undefined,
  now: Date = new Date(),
): DueDateBucket {
  if (!desiredDate) return 'unconfirmed';
  const parsed = new Date(desiredDate);
  if (Number.isNaN(parsed.getTime())) return 'unconfirmed';
  const targetDay = getTunisDayKey(parsed);
  const todayDay = getTunisDayKey(now);
  if (targetDay < todayDay) return 'overdue';
  if (targetDay === todayDay) return 'today';
  return 'upcoming';
}

export function sortActionableOrders<
  T extends { status: string; desired_date: string | null; created_at: string },
>(orders: T[]): T[] {
  return orders
    .filter((order) => ACTIONABLE_ORDER_STATUSES.has(order.status))
    .slice()
    .sort((a, b) => {
      const aTime = a.desired_date ? new Date(a.desired_date).getTime() : Number.POSITIVE_INFINITY;
      const bTime = b.desired_date ? new Date(b.desired_date).getTime() : Number.POSITIVE_INFINITY;
      if (aTime !== bTime) return aTime - bTime;
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    });
}

export function getProductAvailabilityStatus(product: AdminProduct): ProductAvailabilityStatus {
  if (!product.is_active) return 'hidden';
  if (
    !product.is_available ||
    product.variants.length === 0 ||
    !product.variants.some((variant) => variant.is_available)
  ) {
    return 'unavailable';
  }
  const hasOrderableVariant = product.variants.some(
    (variant) => variant.is_available && (!variant.track_stock || variant.stock_quantity > 0),
  );
  return hasOrderableVariant ? 'available' : 'out_of_stock';
}

export function isProductOrderable(product: AdminProduct): boolean {
  return getProductAvailabilityStatus(product) === 'available';
}

export function serviceDeadline(value: string | null, now = new Date()) {
  const day = classifyDueDate(value, now);
  if (!value || day === 'unconfirmed') return null;
  if (day === 'overdue') return 'En retard';
  if (value.length === 10) return day === 'today' ? 'Aujourd’hui' : null;
  const delay = Date.parse(value) - now.getTime();
  if (delay < 0) return 'En retard';
  if (day === 'today') return 'Aujourd’hui';
  return delay <= 86400000 ? 'Dans les 24 h' : null;
}

export type DashboardOrder = {
  id: number;
  order_number: string;
  status: string;
  payment_status: string;
  finance_remaining?: string | null;
  total: number;
  fulfillment_method: string | null;
  zone_name: string | null;
  customer: { name: string | null } | null;
  desired_date: string | null;
  created_at: string;
  items: { product_id: number | null; product_name: string; quantity: number }[];
};

export type DashboardMetric = 'amount' | 'orders' | 'average' | 'items';
export type ServiceMode = 'all' | 'pickup' | 'delivery';
export type RankedProduct = { id: number | null; name: string; quantity: number };

export function orderMode(order: DashboardOrder) {
  return order.fulfillment_method ?? (order.zone_name ? 'delivery' : null);
}

function summarize(days: { millimes: number; orders: number; items: number }[]) {
  let millimes = 0, orders = 0, items = 0;
  for (const day of days) {
    millimes += day.millimes;
    orders += day.orders;
    items += day.items;
  }
  return { amount: millimes / 1000, orders, average: orders ? millimes / orders / 1000 : 0, items };
}

// Compare consecutive calendar days in Tunis, independent of the browser's timezone.
export function dashboardReport(orders: DashboardOrder[], now: Date, days: number, mode: ServiceMode) {
  const today = Date.parse(getTunisDayKey(now));
  const buckets = Array.from({ length: days * 2 }, (_, i) => ({
    date: new Date(today - (days * 2 - 1 - i) * 86400000).toISOString().slice(0, 10),
    millimes: 0, orders: 0, items: 0,
  }));
  const byDate = new Map(buckets.map(day => [day.date, day]));
  const ranking = new Map<number | string, RankedProduct>();
  const recent: DashboardOrder[] = [];
  for (const order of orders) {
    if (mode !== 'all' && mode !== orderMode(order)) continue;
    const day = byDate.get(getTunisDayKey(order.created_at));
    if (!day) continue;
    const current = day.date >= buckets[days].date;
    if (current) recent.push(order);
    // Order volume includes pending orders and delivery fees. It is not cash received.
    if (['cancelled', 'refused'].includes(order.status) || order.payment_status === 'refunded') continue;
    day.millimes += Math.round(order.total * 1000);
    day.orders++;
    for (const item of order.items) {
      day.items += item.quantity;
      if (!current) continue;
      const key = item.product_id ?? item.product_name;
      const product = ranking.get(key) ?? { id: item.product_id, name: item.product_name, quantity: 0 };
      product.quantity += item.quantity;
      ranking.set(key, product);
    }
  }
  const period = (rows: typeof buckets) => ({
    totals: summarize(rows),
    series: rows.map(day => ({ date: day.date, ...summarize([day]) })),
  });
  return {
    current: period(buckets.slice(days)),
    previous: period(buckets.slice(0, days)),
    best: Array.from(ranking.values()).sort((a, b) => b.quantity - a.quantity).slice(0, 5),
    recent: recent.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 6),
  };
}
