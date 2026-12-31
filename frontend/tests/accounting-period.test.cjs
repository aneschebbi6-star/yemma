const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../lib/accounting-period.ts'), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
const lib = {};
new Function('exports', js.outputText)(lib);
const { bounds, previousRange, rangeError, timeline, groupedTimeline } = lib;

test('summary uses the date supplied by the restaurant, including across year boundaries', () => {
  assert.deepEqual(bounds('2027-01-01', 'last7'), { start: '2026-12-26', end: '2027-01-01' });
  assert.deepEqual(bounds('2027-01-01', 'week', true), { start: '2026-12-28', end: '2027-01-01' });
  assert.deepEqual(bounds('2027-01-01', 'week'), { start: '2026-12-28', end: '2027-01-03' });
  assert.deepEqual(bounds('2027-01-01', 'month', true), { start: '2027-01-01', end: '2027-01-01' });
});

test('previous periods respect leap years, half months and inclusive custom dates', () => {
  assert.deepEqual(previousRange(bounds('2024-03-13', 'month'), 'month'), { start: '2024-02-01', end: '2024-02-29' });
  assert.deepEqual(previousRange(bounds('2024-03-13', 'half'), 'half'), { start: '2024-02-16', end: '2024-02-29' });
  assert.deepEqual(previousRange({ start: '2024-03-01', end: '2024-03-03' }, 'custom'), { start: '2024-02-27', end: '2024-02-29' });
});

test('reject empty, invalid, reversed or overlong ranges before fetching', () => {
  for (const start of ['', '2025-02-29', '2026-01-02', '2024-01-01']) assert.ok(rangeError({ start, end: '2026-01-01' }));
  assert.equal(rangeError({ start: '2024-01-01', end: '2025-01-01' }), '');
  assert.equal(rangeError(bounds('', 'month')).length > 0, true);
});

test('timeline keeps inactive dates and exact signed millimes across partial months', () => {
  const days = timeline({ start: '2026-12-30', end: '2027-02-01' }, [
    { day: '2026-12-30', receipts: '0.100', expenses: '0.200', result: '-0.100' },
    { day: '2026-12-31', receipts: '0.200', expenses: '-0.073', result: '0.273' },
    { day: '2027-02-01', receipts: '-1.000', expenses: '0.000', result: '-1.000' },
  ]);
  assert.equal(days.length, 34);
  assert.equal(days[2].row, undefined);
  const months = groupedTimeline(days, 'month');
  assert.equal(months.length, 3);
  assert.deepEqual(months[0].row, { day: '2026-12-30', receipts: '0.300', expenses: '0.127', result: '0.173' });
  assert.equal(months[1].row, undefined);
  assert.equal(months[2].row.result, '-1.000');
  assert.equal(groupedTimeline(days, 'week')[0].end, '2027-01-03');
});
