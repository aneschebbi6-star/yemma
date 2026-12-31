const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

function load(file, imports = {}, globals = {}) {
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
  const exports = {};
  new Function('exports', 'require', ...Object.keys(globals), outputText)(
    exports, (name) => imports[name], ...Object.values(globals),
  );
  return exports;
}

const destination = load('lib/admin-destination.ts');

test('private return paths retain filters and external or login URLs fall back', () => {
  assert.equal(destination.adminDestination('/admin/commandes?statut=pending'), '/admin/commandes?statut=pending');
  assert.equal(destination.adminDestination('/admin/comptabilite?order=42'), '/admin/comptabilite?order=42');
  for (const url of [null, 'https://external.test', '//external.test', '/admin/connexion', '/admin/../public', '/admin/commandes\\external']) {
    assert.equal(destination.adminDestination(url), '/admin/dashboard');
  }
});

test('middleware checks sessions before rendering and separates outage from expiry', async () => {
  let status = 200;
  let calls = 0;
  const { middleware } = load('middleware.ts', {
    './lib/admin-destination': destination,
    'next/server': { NextResponse: class extends Response {
      static next() { return new Response('next'); }
      static redirect(url) { return Response.redirect(url, 307); }
    } },
  }, { fetch: async () => { calls++; return new Response(null, { status }); } });
  const request = (pathname, token) => ({
    nextUrl: { pathname, search: '?statut=pending' },
    url: 'https://yemma.test' + pathname,
    cookies: { get: () => token ? { value: token } : undefined },
  });
  const missing = await middleware(request('/admin/commandes'));
  assert.equal(missing.status, 307);
  assert.equal(new URL(missing.headers.get('location')).searchParams.get('next'), '/admin/commandes?statut=pending');
  assert.equal((await middleware(request('/admin/connexion'))).status, 200);
  assert.equal(calls, 0);
  assert.equal((await middleware(request('/admin/commandes', 'a'.repeat(43)))).status, 200);
  status = 401;
  const expired = await middleware(request('/admin/commandes', 'a'.repeat(43)));
  assert.equal(new URL(expired.headers.get('location')).searchParams.get('reason'), 'expired');
  status = 500;
  assert.equal((await middleware(request('/admin/commandes', 'a'.repeat(43)))).status, 503);
});

test('concurrent 401 responses trigger only one redirect and leave room for logout replay', async () => {
  const redirects = [];
  const events = [];
  const { adminFetch } = load('lib/admin-api.ts', { './admin-destination': destination }, {
    fetch: async (_url, init) => {
      if (init.method === 'POST') assert.equal(init.headers.get('X-Yemma-CSRF'), 'csrf');
      return new Response(null, { status: 401 });
    },
    document: { cookie: 'yemma_admin_csrf=csrf' },
    window: {
      location: { pathname: '/admin/commandes', search: '', replace: (url) => redirects.push(url) },
      dispatchEvent: (event) => events.push(event.type),
    },
  });
  await adminFetch('/api/v1/admin/auth/login');
  await adminFetch('/api/v1/admin/auth/logout', { method: 'POST' });
  assert.equal(redirects.length, 0);
  await Promise.all([adminFetch('/api/v1/admin/auth/me'), adminFetch('/api/v1/admin/orders')]);
  assert.equal(redirects.length, 1);
  assert.equal(events.length, 1);
});

test('a protected request alone cannot expire an active session', async () => {
  const redirects = [];
  const { adminFetch } = load('lib/admin-api.ts', { './admin-destination': destination }, {
    fetch: async url => new Response(null, { status: url.endsWith('/me') ? 200 : 401 }),
    window: { location: { pathname: '/admin/dashboard', replace: url => redirects.push(url) } },
  });
  const response = await adminFetch('/api/v1/admin/orders');
  assert.equal(response.status, 401);
  assert.deepEqual(redirects, []);
});

test('confirmed logout returns to the public homepage and broadcasts once', () => {
  const redirects = [];
  const signals = [];
  const { endAdminSession } = load('lib/admin-api.ts', { './admin-destination': destination }, {
    window: {
      location: { pathname: '/admin/dashboard', search: '', replace: (url) => redirects.push(url) },
      dispatchEvent: () => {},
    },
    localStorage: { setItem: (key) => signals.push(key) },
    crypto: { randomUUID: () => 'test-event' },
  });
  endAdminSession('logout', true);
  endAdminSession('logout', true);
  assert.deepEqual(redirects, ['/']);
  assert.deepEqual(signals, ['yemma:admin-session-ended']);
});
