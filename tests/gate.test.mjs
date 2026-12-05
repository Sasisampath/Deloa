// REQUIRE_SUBSCRIPTION=true: the manufacturer cannot send commercial terms until the exporter plan is active.
// Stripe is a LOCAL FIXTURE here (NODE_ENV=test only). This is not evidence about the real Stripe service.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sessions = new Map();
let fake, app, base, dir;
const listen = srv => new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));

function fixtures(req, res) {
  const chunks = [];
  req.on('data', c => chunks.push(c)).on('end', () => {
    const reply = (status, v) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(v)); };
    const p = new URL(req.url, 'http://x').pathname;
    if (p === '/v1/checkout/sessions' && req.method === 'POST') {
      const f = new URLSearchParams(Buffer.concat(chunks).toString()), metadata = {};
      for (const [k, v] of f) { const m = k.match(/^metadata\[(\w+)\]$/); if (m) metadata[m[1]] = v; }
      const s = { id: 'cs_test_gate_1', livemode: false, mode: f.get('mode'), status: 'open', payment_status: 'unpaid', currency: f.get('line_items[0][price_data][currency]'), amount_total: Number(f.get('line_items[0][price_data][unit_amount]')), url: 'https://checkout.stripe.test/gate', metadata };
      sessions.set(s.id, s); return reply(200, s);
    }
    const m = p.match(/^\/v1\/checkout\/sessions\/(\w+)$/);
    if (m && sessions.has(m[1])) return reply(200, sessions.get(m[1]));
    reply(404, { error: { message: 'No such fixture' } });
  });
}

before(async () => {
  fake = http.createServer(fixtures); const fakePort = await listen(fake);
  const probe = http.createServer(); const port = await listen(probe); await new Promise(r => probe.close(r));
  base = `http://127.0.0.1:${port}`; dir = mkdtempSync(join(tmpdir(), 'deloa-gate-'));
  app = spawn(process.execPath, ['src/server.mjs'], { env: { PATH: process.env.PATH, NODE_ENV: 'test', PORT: String(port), BASE_URL: base, DB_PATH: join(dir, 'test.sqlite'), STRIPE_SECRET_KEY: 'sk_test_fixture_only', STRIPE_BASE_URL: `http://127.0.0.1:${fakePort}`, REQUIRE_SUBSCRIPTION: 'true', NODE_NO_WARNINGS: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((resolve, reject) => { app.stdout.on('data', d => String(d).includes('Deloa sandbox') && resolve()); app.on('exit', c => reject(new Error('server exited ' + c))); setTimeout(() => reject(new Error('server start timeout')), 8000).unref(); });
});
after(() => { app?.kill(); fake?.close(); if (dir) rmSync(dir, { recursive: true, force: true }); });

function actor() {
  let cookie = '';
  return async (path, body) => {
    const headers = { ...(cookie ? { Cookie: cookie } : {}), ...(body !== undefined ? { Origin: base, 'Content-Type': 'application/json' } : {}) };
    const r = await fetch(base + path, body === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(body) });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: r.status, body: await r.json() };
  };
}
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body; };

test('subscription gate: seller terms and approval need an active exporter plan; the buyer is never gated', async () => {
  const seller = actor(), buyer = actor();
  ok(await seller('/api/signup', { email: 'maker@example.test', password: 'correct-horse-1', name: 'Maker', role: 'seller', language: 'ta' }), 201);
  ok(await buyer('/api/signup', { email: 'buyer@example.test', password: 'correct-horse-2', name: 'Buyer', role: 'buyer', language: 'fr' }), 201);
  let me = ok(await seller('/api/me')); assert.equal(me.requireSubscription, true); assert.equal(me.billing.status, 'none');
  const id = ok(await buyer('/api/orders', { sellerId: me.user.id }), 201).id;
  let o = ok(await buyer(`/api/orders/${id}/terms`, { version: 1, patch: { product: 'Cotton bags', quantity: 100, destination: 'France' } }));
  const offer = { unitMinor: 250, shippingMinor: 5000, depositPct: 30, leadDays: 15 };
  assert.match(ok(await seller(`/api/orders/${id}/terms`, { version: o.version, patch: offer }), 402).error, /exporter plan/);
  assert.equal(ok(await seller(`/api/orders/${id}`)).terms.unitMinor, null);
  // A checkout that is merely open does not unlock anything.
  const b = ok(await seller('/api/billing/checkout', {})).billing; assert.equal(b.status, 'checkout_open');
  ok(await seller(`/api/orders/${id}/terms`, { version: o.version, patch: offer }), 402);
  // Only a session Stripe reports as complete and paid activates the plan.
  Object.assign(sessions.get(b.sessionId), { status: 'complete', payment_status: 'paid', subscription: 'sub_gate_1', customer: 'cus_gate_1' });
  assert.equal(ok(await seller('/api/billing/reconcile', {})).billing.status, 'active');
  o = ok(await seller(`/api/orders/${id}/terms`, { version: o.version, patch: offer })); assert.equal(o.quote.deposit, 9000);
  ok(await seller(`/api/orders/${id}/approve`, { version: o.version }));
  assert.equal(ok(await buyer(`/api/orders/${id}/approve`, { version: o.version })).status, 'approved');
});
