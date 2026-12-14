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
