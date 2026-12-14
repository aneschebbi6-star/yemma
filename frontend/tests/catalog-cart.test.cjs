const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { beforeEach, test } = require('node:test');
const ts = require('typescript');

// Run the application's TypeScript modules with the project's existing compiler.
const library = new Map();
function load(name) {
  if (!library.has(name)) {
    const source = fs.readFileSync(path.join(__dirname, '../lib', `${name}.ts`), 'utf8');
    const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
    const exports = {};
    new Function('exports', 'require', js.outputText)(exports, (dependency) => load(dependency.slice(2)));
    library.set(name, exports);
  }
  return library.get(name);
}

const { addToCart, calculateCartSubtotal, getCart, refreshCart, saveCart } = load('cart');
const { fetchProduct } = load('catalog');
const { resolveProductImageUrl } = load('media');
const { API_ORIGIN } = load('api');
const snapshot = require('../../backend/alembic/versions/catalog_0004.json');

let products;
function cartItem(product, variant, overrides = {}) {
  return {
    variantId: variant.public_id,
    productSlug: product.slug,
    productName: product.name,
    variantName: variant.name,
    quantity: 1,
    unit: variant.unit,
    unitPrice: Number(variant.price),
    ...overrides,
  };
}

beforeEach(() => {
  const storage = new Map();
  global.window = new EventTarget();
  global.localStorage = { getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value) };
  let id = 0;
  products = snapshot.products.map((product) => ({
    ...product,
    discount_percent: '0.00',
    variants: product.variants.map((variant) => ({
      ...variant,
      public_id: `fd300000-0000-4000-a000-${String(++id).padStart(12, '0')}`,
      discounted_price: variant.price,
      in_stock: true,
    })),
  }));
  global.fetch = async () => ({ ok: true, json: async () => products });
});

test('all original variants can be added and prices remain numeric', async () => {
  assert.equal(products.length, 9);
  for (const product of products) {
    for (const image of product.images) {
      assert.ok(fs.existsSync(path.join(__dirname, '../public', image.image_url)));
    }
    for (const variant of product.variants) assert.ok(addToCart(cartItem(product, variant)));
  }
  const { items, reviewRequired } = await refreshCart();
  assert.equal(items.length, 23);
  assert.equal(reviewRequired, false);
  assert.equal(calculateCartSubtotal(items), 534.291);
});

test('legacy identifiers map to the correct filling and combine with current entries', async () => {
  const msemen = products[0];
  saveCart(msemen.variants.map((variant) => cartItem(msemen, variant, { variantId: variant.legacy_cart_id })));
  addToCart(cartItem(msemen, msemen.variants[3]));
  const { items, notice } = await refreshCart();
  assert.equal(notice, '');
  assert.equal(items.length, 9);
  assert.equal(items[3].variantName, 'Poulet · 10 cm');
  assert.equal(items[3].quantity, 2);
  assert.equal(items[6].variantName, 'Thon · 10 cm');
  assert.deepEqual(getCart(), items);
});

test('review reflects prices, the tracked stock limit and discontinued variants', async () => {
  const product = products[0];
  const [first, second, third] = product.variants;
  saveCart([
    cartItem(product, first, { quantity: 5 }),
    cartItem(product, second),
    cartItem(product, third, { variantId: 'unknown' }),
  ]);
  Object.assign(first, { discounted_price: '2.111', track_stock: true, stock_quantity: 2 });
  second.is_available = false;
  const result = await refreshCart();
  assert.equal(result.reviewRequired, true);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].quantity, 2);
  assert.equal(result.items[0].unitPrice, 2.111);
  assert.match(result.notice, /indisponibles.*quantités.*prix/);
  assert.equal(addToCart({ ...result.items[0], quantity: 1 }), false);
});

test('network failure leaves even a legacy cart intact and a missing product is distinct', async () => {
  const product = products[0];
  const variant = product.variants[0];
  const original = [cartItem(product, variant, { variantId: variant.legacy_cart_id })];
  saveCart(original);
  global.fetch = async () => ({ ok: false, status: 503 });
  await assert.rejects(refreshCart, /Impossible de charger/);
  assert.deepEqual(getCart(), original);
  await assert.rejects(() => fetchProduct(product.slug), /Impossible de charger/);
  global.fetch = async () => ({ ok: false, status: 404 });
  assert.equal(await fetchProduct('absent'), null);
  assert.equal(resolveProductImageUrl('/media/test.webp'), `${API_ORIGIN}/media/test.webp`);
});
