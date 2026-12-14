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
