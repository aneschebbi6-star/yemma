const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

function load(store, fetch) {
  const source = readFileSync(join(__dirname, '../lib/order-attempt.ts'), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
  const exports = {};
  const storage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: (key) => store.delete(key),
  };
  new Function('exports', 'sessionStorage', 'crypto', 'fetch', outputText)(exports, storage, globalThis.crypto, fetch);
  return exports;
}

test('double submission and reload reuse the same key and body after a lost response', async () => {
  const store = new Map();
  const requests = [];
  const fetch = async (url, init) => {
    requests.push(JSON.parse(init.body));
    if (requests.length === 1) throw new Error('response lost');
    return new Response(JSON.stringify({ order_number: 'YM-TEST' }), { status: 201 });
  };
  const initial = load(store, fetch);
  const slot = 'checkout';
  const first = initial.beginOrderAttempt(slot, { payload: { quantity: 1 } });
  assert.deepEqual(initial.beginOrderAttempt(slot, { payload: { quantity: 2 } }), first);
  await assert.rejects(initial.sendOrderAttempt('/orders', first), /response lost/);
  const reloaded = load(store, fetch);
  const saved = reloaded.readOrderAttempt(slot);
  assert.deepEqual(saved, first);
  assert.equal((await reloaded.sendOrderAttempt('/orders', saved)).order_number, 'YM-TEST');
  assert.deepEqual(requests[0], requests[1]);
  reloaded.finishOrderAttempt(slot, first.key);
  assert.equal(reloaded.readOrderAttempt(slot), null);
});

test('only confirmed responses and explicit rejection can terminate a retry', async () => {
  for (const [status, rejected] of [[400, true], [410, true], [422, true], [409, false], [500, false], [201, false]]) {
    const service = load(new Map(), async () => new Response('{}', { status }));
    const attempt = service.beginOrderAttempt('checkout', { payload: {} });
    await assert.rejects(service.sendOrderAttempt('/orders', attempt), { rejected });
    assert.deepEqual(service.readOrderAttempt('checkout'), attempt);
  }
});
