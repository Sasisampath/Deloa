// AI provider adapter with AI_PROVIDER=gemini. Gemini is a LOCAL FIXTURE here: this proves the adapter,
// the server-side checks on model output and the failure handling, not the real service.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkProposal } from '../src/providers.mjs';

const KEY = 'fixture-gemini-key', calls = [];
const tr = { en: 'Hello', ta: 'வணக்கம்', fr: 'Bonjour' };
const REPLY = {
  good: { product: ' Cotton bags ', quantity: 100, customization: 'Logo', destination: 'France', unitMinor: null, shippingMinor: null, depositPct: null, leadDays: null, clarification: null, ...tr },
  // Out-of-range, wrongly typed and out-of-scope values, as a careless or manipulated model might return them.
  wild: { product: 42, quantity: -5, customization: null, destination: 'Germany', unitMinor: 2.5, shippingMinor: -1, depositPct: 250, leadDays: '21', clarification: 'x'.repeat(900), approved: true, status: 'paid', ...tr },
  seller: { product: 'Free bags', quantity: 1, customization: null, destination: null, unitMinor: 250, shippingMinor: 4000, depositPct: 30, leadDays: 21, clarification: null, ...tr },
};
let fake, app, base, dir;
const listen = srv => new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));
before(async () => {
  fake = http.createServer((req, res) => { const chunks = []; req.on('data', c => chunks.push(c)).on('end', () => {
    const body = JSON.parse(Buffer.concat(chunks)); calls.push({ url: req.url, key: req.headers['x-goog-api-key'], body });
    const reply = (s, v) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(v)); };
    const parts = body.contents[0].parts, text = t => reply(200, { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: t }] } }] });
    if (parts.some(p => p.inlineData)) return text('  Bonjour, 250 sacs.  ');
    const msg = JSON.parse(parts[0].text).message;
    if (msg === 'quota') return reply(429, { error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded for key AIzaFixtureSecretKey123' } });
    if (msg === 'blocked') return reply(200, { candidates: [{ finishReason: 'SAFETY' }] });
    if (msg === 'prose') return text('Sure! Here is the translation.');
    text(JSON.stringify(REPLY[msg]));
  }); });
  const fakePort = await listen(fake);
  const probe = http.createServer(); const port = await listen(probe); await new Promise(r => probe.close(r));
  base = `http://127.0.0.1:${port}`; dir = mkdtempSync(join(tmpdir(), 'deloa-test-'));
  app = spawn(process.execPath, ['src/server.mjs'], { env: { PATH: process.env.PATH, NODE_ENV: 'test', PORT: String(port), BASE_URL: base, DB_PATH: join(dir, 'test.sqlite'), AI_PROVIDER: 'gemini', GEMINI_API_KEY: KEY, GEMINI_BASE_URL: `http://127.0.0.1:${fakePort}`, WHATSAPP_ENABLED: 'false' }, stdio: ['ignore', 'pipe', 'ignore'] });
  await new Promise((resolve, reject) => { app.stdout.on('data', d => String(d).includes('Deloa sandbox') && resolve()); app.on('exit', c => reject(new Error('server exited ' + c))); setTimeout(() => reject(new Error('server start timeout')), 8000).unref(); });
});
after(() => { app?.kill(); fake?.close(); if (dir) rmSync(dir, { recursive: true, force: true }); });
function actor() { let cookie = ''; return async (path, body, type) => {
  const headers = { ...(cookie ? { Cookie: cookie } : {}), ...(body !== undefined ? { Origin: base, 'Content-Type': type || 'application/json' } : {}) };
  const r = await fetch(base + path, body === undefined ? { headers } : { method: 'POST', headers, body: type ? body : JSON.stringify(body) });
  const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0]; return { status: r.status, body: await r.json() }; }; }
const ok = (r, s = 200) => { assert.equal(r.status, s, JSON.stringify(r.body)); return r.body; };

test('model output is checked: bad types, ranges and out-of-scope values become null', () => {
  const c = checkProposal(REPLY.wild);
  assert.deepEqual([c.product, c.quantity, c.destination, c.unitMinor, c.shippingMinor, c.depositPct, c.leadDays], [null, null, null, null, null, null, null]);
  assert.equal(c.clarification.length, 400); assert.equal(c.approved, undefined); assert.equal(c.status, undefined);
  assert.equal(checkProposal(REPLY.good).product, 'Cotton bags');
  for (const bad of [null, [], 'text', { ...REPLY.good, ta: '' }, { ...REPLY.good, fr: 5 }]) assert.throws(() => checkProposal(bad), { status: 502 });
});

test('Gemini adapter: same API contract, key only in a header, nothing saved on failure', async () => {
  const seller = actor(), buyer = actor();
  ok(await seller('/api/signup', { name: 'Kovai Textiles', email: 's@example.test', password: 'fixture-pass-1', role: 'seller', language: 'ta' }), 201);
  ok(await buyer('/api/signup', { name: 'Atelier Lyon', email: 'b@example.test', password: 'fixture-pass-2', role: 'buyer', language: 'fr' }), 201);
  const me = ok(await buyer('/api/me')); assert.equal(me.ai, true);
  const id = ok(await buyer('/api/orders', { sellerId: me.sellers[0].id }), 201).id, send = (who, text) => who(`/api/orders/${id}/message`, { text });
  let o = ok(await send(buyer, 'good')); const m = o.messages[0];
  assert.deepEqual(m.proposal, { product: 'Cotton bags', quantity: 100, customization: 'Logo', destination: 'France' });
  assert.deepEqual(m.translations, tr); assert.equal(m.clarification, null); assert.equal(o.version, 1, 'a proposal is never applied by the model');
  const call = calls.at(-1); assert.equal(call.key, KEY); assert.ok(!call.url.includes(KEY)); assert.match(call.url, /^\/v1beta\/models\/gemini-3\.5-flash-lite:generateContent$/);
  assert.equal(call.body.generationConfig.responseMimeType, 'application/json'); assert.deepEqual(JSON.parse(call.body.contents[0].parts[0].text).role, 'buyer');
  o = ok(await send(buyer, 'wild')); assert.deepEqual(o.messages[1].proposal, {}); assert.equal(o.status, 'draft'); assert.equal(o.payment, null); assert.deepEqual(o.approvals, { buyer: null, seller: null });
  o = ok(await send(buyer, 'seller')); assert.deepEqual(o.messages[2].proposal, { product: 'Free bags', quantity: 1 }, 'a buyer message never carries a price');
  o = ok(await send(seller, 'seller')); assert.deepEqual(o.messages[3].proposal, { unitMinor: 250, shippingMinor: 4000, depositPct: 30, leadDays: 21 });
  const quota = await send(buyer, 'quota'); assert.equal(quota.status, 502); assert.match(quota.body.error, /quota reached; nothing was saved/); assert.doesNotMatch(JSON.stringify(quota.body), /AIza|fixture-gemini-key/);
  ok(await send(buyer, 'blocked'), 502); ok(await send(buyer, 'prose'), 502);
  assert.equal(ok(await buyer(`/api/orders/${id}`)).messages.length, 4, 'failed calls saved nothing');
  const v = ok(await buyer(`/api/orders/${id}/voice`, Buffer.from('fixture-audio'), 'audio/webm;codecs=opus')); assert.equal(v.text, 'Bonjour, 250 sacs.');
  const audio = calls.at(-1).body.contents[0].parts.find(p => p.inlineData).inlineData; assert.equal(audio.mimeType, 'audio/webm'); assert.equal(Buffer.from(audio.data, 'base64').toString(), 'fixture-audio');
  ok(await buyer(`/api/orders/${id}/voice`, Buffer.from('x'), 'text/plain'), 400);
});
