const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

function loadLib(name) {
  const source = fs.readFileSync(path.join(__dirname, '../lib', `${name}.ts`), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
  const exports = {};
  new Function('exports', 'require', js.outputText)(exports, () => ({}));
  return exports;
}

const {
  classifyDueDate,
  getProductAvailabilityStatus,
  getTunisDayKey,
  isProductOrderable,
  sortActionableOrders,
} = loadLib('admin-dashboard');

test('classifyDueDate uses Africa/Tunis timezone for today, overdue, upcoming and unconfirmed', () => {
  // 2026-12-13T22:30:00Z is 2026-12-13 23:30 in Africa/Tunis (UTC+1)
  const now = new Date('2026-12-13T22:30:00Z');
  assert.equal(getTunisDayKey(now), '2026-12-13');

  // 2026-12-13T23:30:00Z is 2026-12-14 00:30 in Africa/Tunis -> upcoming!
  assert.equal(classifyDueDate('2026-12-13T23:30:00Z', now), 'upcoming');
  assert.equal(classifyDueDate('2026-12-13T10:00:00Z', now), 'today');
  assert.equal(classifyDueDate('2026-12-12T18:00:00Z', now), 'overdue');
  assert.equal(classifyDueDate(null, now), 'unconfirmed');
});

test('sortActionableOrders filters terminal statuses and orders nearest desired_date first', () => {
  const orders = [
    { id: 1, status: 'delivered', desired_date: '2026-12-13T10:00:00Z', created_at: '2026-12-12T08:00:00Z' },
    { id: 2, status: 'pending', desired_date: null, created_at: '2026-12-12T09:00:00Z' },
    { id: 3, status: 'preparing', desired_date: '2026-12-14T12:00:00Z', created_at: '2026-12-12T10:00:00Z' },
    { id: 4, status: 'confirmed', desired_date: '2026-12-13T12:00:00Z', created_at: '2026-12-12T11:00:00Z' },
    { id: 5, status: 'cancelled', desired_date: '2026-12-13T09:00:00Z', created_at: '2026-12-12T07:00:00Z' },
  ];

  const sorted = sortActionableOrders(orders);
  assert.deepEqual(
    sorted.map((o) => o.id),
    [4, 3, 2],
  );
});

test('getProductAvailabilityStatus distinguishes hidden, unavailable, out_of_stock and available', () => {
  const base = {
    id: 1,
    is_active: true,
    is_available: true,
    variants: [],
  };

  assert.equal(getProductAvailabilityStatus({ ...base, is_active: false }), 'hidden');
  assert.equal(getProductAvailabilityStatus({ ...base, is_available: false }), 'unavailable');
  assert.equal(getProductAvailabilityStatus({ ...base, variants: [] }), 'unavailable');
  assert.equal(
    getProductAvailabilityStatus({
      ...base,
      variants: [{ is_available: true, track_stock: true, stock_quantity: 0 }],
    }),
    'out_of_stock',
  );
  assert.equal(
    isProductOrderable({
      ...base,
      variants: [{ is_available: true, track_stock: true, stock_quantity: 0 }],
    }),
    false,
  );

  const orderable = {
    ...base,
    variants: [
      { is_available: true, track_stock: true, stock_quantity: 0 },
      { is_available: true, track_stock: true, stock_quantity: 3 },
    ],
  };
  assert.equal(getProductAvailabilityStatus(orderable), 'available');
  assert.equal(isProductOrderable(orderable), true);
});

test('service deadlines respect date precision and Tunis midnight', () => {
  const { serviceDeadline } = loadLib('admin-dashboard');
  const now = new Date('2026-12-13T12:00:00Z');
  assert.equal(serviceDeadline('2026-12-13', now), 'Aujourd’hui');
  assert.equal(serviceDeadline('2026-12-13T11:59:00Z', now), 'En retard');
  assert.equal(serviceDeadline('2026-12-13T23:30:00Z', now), 'Dans les 24 h');
  assert.equal(serviceDeadline('2026-12-14', now), null);
  assert.equal(serviceDeadline(null, now), null);
});

const { dashboardReport } = loadLib('admin-dashboard');
const today = new Date('2026-01-07T15:00:00Z');
const order = {
  created_at: '2025-12-31T23:00:00Z', total: 12.125, status: 'pending',
  payment_status: 'unpaid', fulfillment_method: 'pickup',
  items: [{ product_id: 1, product_name: 'Pastilla', quantity: 3 }],
};

test('order reporting compares adjacent Tunis periods across the new year', () => {
  const report = dashboardReport([
    order, { ...order, created_at: '2025-12-31T22:59:59Z', total: 5 },
    { ...order, created_at: '2025-12-24T22:59:59Z' },
    { ...order, created_at: '2026-01-07T10:00:00Z', total: 10.115 },
  ], today, 7, 'all');
  assert.deepEqual(report.current.totals, { amount: 22.24, orders: 2, average: 11.12, items: 6 });
  assert.equal(report.current.series[0].date, '2026-01-01');
  assert.equal(report.current.series[5].orders, 0);
  assert.equal(report.previous.series[6].amount, 5);
  assert.equal(report.previous.totals.orders, 1);
  assert.equal(report.recent[0].total, 10.115);
  assert.equal(report.best[0].quantity, 6);
});

test('cancelled, refused and refunded orders remain in history only', () => {
  const report = dashboardReport([
    { ...order, status: 'cancelled' }, { ...order, status: 'refused' },
    { ...order, payment_status: 'refunded' },
  ], today, 30, 'all');
  assert.equal(report.recent.length, 3);
  assert.deepEqual(report.current.totals, { amount: 0, orders: 0, average: 0, items: 0 });
  assert.deepEqual(report.best, []);
});

test('service filter applies to both periods and groups variants by product, including historical products', () => {
  const orders = [order, { ...order, created_at: '2025-12-29T00:00:00Z' }, {
    ...order, fulfillment_method: null, zone_name: 'Ariana', items: [
      ...order.items, { product_id: 1, product_name: 'Pastilla royale', quantity: 1 },
      { product_id: null, product_name: 'Tajine', quantity: 7 },
    ],
  }];
  const report = dashboardReport(orders, today, 7, 'delivery');
  assert.equal(report.recent.length, 1);
  assert.equal(report.previous.totals.orders, 0);
  assert.deepEqual(report.best.map(p => p.quantity), [7, 4]);
  assert.equal(dashboardReport(orders, today, 7, 'pickup').previous.totals.orders, 1);
  assert.equal(dashboardReport([], today, 90, 'all').previous.series.length, 90);
});
