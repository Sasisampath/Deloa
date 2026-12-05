// Sales lifecycle: manufacturer profile, shareable enquiry link, enquiry -> Living Deal, clarification,
// reminders and metrics. Pure rules first, then the real server process on a throwaway database.
// OpenAI is a LOCAL FIXTURE here; this is not evidence that the real service was exercised.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { newOrder, changeTerms, approve } from '../src/domain.mjs';
import { slugify, cleanProfile, publicProfile, newEnquiry, convertEnquiry, archiveEnquiry, missing, remind, waWindowOpen, metrics } from '../src/sales.mjs';

const DAY = 86400000;
const status = fn => { try { fn(); } catch (e) { return e.status; } return 0; };

test('profile: validated, bounded, and the slug never changes once issued', () => {
  assert.equal(slugify('  Kovai Textiles & Sons — Coimbatore '), 'kovai-textiles-sons-coimbatore');
  assert.equal(slugify('Café Été'), 'cafe-ete');
  const p = cleanProfile({ businessName: ' Kovai  Textiles ', description: 'x'.repeat(900), products: ['Tote bags', 'Tote bags', '', 7], languages: ['ta', 'en'], minOrder: 50, leadDays: 21, email: 'leak@example.test' }, null, () => false);
  assert.equal(p.slug, 'kovai-textiles'); assert.equal(p.businessName, 'Kovai Textiles'); assert.equal(p.description.length, 600);
  assert.deepEqual(p.products, ['Tote bags']); assert.equal(p.email, undefined);
  assert.equal(cleanProfile({ businessName: 'Renamed Mills' }, p, () => false).slug, 'kovai-textiles');
  assert.equal(cleanProfile({ businessName: 'Kovai Textiles' }, null, () => true, () => 'ab12').slug, 'kovai-textiles-ab12');
  assert.equal(cleanProfile({ businessName: 'கோவை நெசவு' }, null, () => false, () => 'ab12').slug, 'maker-ab12');
  for (const bad of [{}, { businessName: 'x' }, { businessName: 'Ok name', languages: ['de'] }, { businessName: 'Ok name', minOrder: 1.5 }, { businessName: 'Ok name', leadDays: 0 }, { businessName: 'Ok name', products: 'bags' }])
    assert.equal(status(() => cleanProfile(bad, null, () => false)), 400, JSON.stringify(bad));
  assert.deepEqual(Object.keys(publicProfile(p)).sort(), ['businessName', 'city', 'country', 'description', 'languages', 'leadDays', 'minOrder', 'products', 'region', 'slug']);
});

test('enquiry: stored as typed; only its owner converts it, once, with buyer fields only', () => {
  const seller = { id: 's', role: 'seller' }, buyer = { id: 'b', role: 'buyer', name: 'Atelier', email: 'B@Example.test' }, other = { id: 'x', role: 'buyer' };
  const base = { name: 'Claire', email: 'Claire@Example.test', language: 'fr', message: ' Bonjour ', product: 'Sacs', quantity: 100, country: 'France', unitMinor: 1 };
  for (const bad of [{ ...base, email: 'nope' }, { ...base, language: 'de' }, { ...base, message: '' }, { ...base, message: 'x'.repeat(2001) }, { ...base, quantity: 0 }, { ...base, quantity: '100' }, { ...base, name: '' }])
    assert.equal(status(() => newEnquiry(seller, bad, null, 'h')), 400);
  const e = newEnquiry(seller, base, null, 'h');
  assert.equal(e.email, 'claire@example.test'); assert.equal(e.message, 'Bonjour'); assert.equal(e.status, 'new'); assert.equal(e.buyerId, null); assert.equal(e.unitMinor, undefined);
  assert.equal(status(() => convertEnquiry(e, seller, 'h')), 403);
  assert.equal(status(() => convertEnquiry(e, other, 'wrong')), 404);
  assert.equal(status(() => convertEnquiry(e, other, null)), 404);
  const o = convertEnquiry(e, other, 'h');
  assert.deepEqual([o.buyerId, o.sellerId, o.status, o.version], ['x', 's', 'draft', 2]);
  assert.deepEqual([o.terms.product, o.terms.quantity, o.terms.destination, o.terms.unitMinor], ['Sacs', 100, 'France', null]);
  assert.deepEqual(o.approvals, { buyer: null, seller: null }); assert.equal(o.enquiry.message, 'Bonjour');
  assert.deepEqual([e.status, e.orderId, e.buyerId], ['converted', o.id, 'x']);
  assert.equal(status(() => convertEnquiry(e, other, 'h')), 409);
  // Sent while signed in: bound to that buyer, a token cannot move it to someone else. Unsupported country is not prefilled.
  const mine = newEnquiry(seller, { language: 'fr', message: 'Bonjour', country: 'Germany' }, buyer, 'h2');
  assert.deepEqual([mine.name, mine.email, mine.buyerId], ['Atelier', 'b@example.test', 'b']);
  assert.equal(status(() => convertEnquiry(mine, other, 'h2')), 404);
  const o2 = convertEnquiry(mine, buyer, null); assert.equal(o2.version, 1); assert.equal(o2.terms.destination, '');
  const a = newEnquiry(seller, base, null, 'h3');
  assert.equal(status(() => archiveEnquiry(a, { id: 'other-seller' })), 404);
  archiveEnquiry(a, seller); assert.equal(a.status, 'archived');
  assert.equal(status(() => archiveEnquiry(a, seller)), 409); assert.equal(status(() => convertEnquiry(a, other, 'h3')), 409);
});

test('missing fields, reminders and metrics come from stored state only', () => {
  const o = newOrder('b', 's');
  assert.deepEqual(missing(o), { buyer: ['product', 'quantity', 'destination'], seller: ['unitMinor', 'shippingMinor', 'depositPct', 'leadDays'] });
  changeTerms(o, 'buyer', { product: 'Bags', quantity: 100, destination: 'France' });
  changeTerms(o, 'seller', { unitMinor: 250, shippingMinor: 0, depositPct: 30, leadDays: 15 });
  assert.deepEqual(missing(o), { buyer: [], seller: [] }, 'free shipping (0) and no customization are complete');
  assert.equal(status(() => remind(o, 'seller', 0)), 409, 'not before both approve');
  approve(o, 'buyer', o.version); approve(o, 'seller', o.version);
  assert.equal(status(() => remind(o, 'buyer', 0)), 403);
  const t = 1e12, r = remind(o, 'seller', t); assert.equal(r.channel, 'in_app'); assert.equal(o.status, 'approved'); assert.deepEqual(o.approvals, { buyer: o.version, seller: o.version });
  assert.equal(status(() => remind(o, 'seller', t + DAY - 1)), 429);
  remind(o, 'seller', t + DAY); remind(o, 'seller', t + 2 * DAY);
  assert.equal(status(() => remind(o, 'seller', t + 3 * DAY)), 409);
  const paid = newOrder('b', 's'); paid.status = 'paid'; paid.payment = { amount: 9000 }; paid.enquiry = { id: 'e' };
  const claimed = newOrder('b', 's'); claimed.status = 'paid'; // "paid" without a Stripe payment record is not counted
  const foreign = newOrder('b', 'other'); foreign.status = 'paid'; foreign.payment = { amount: 5 };
  const s = { orders: [o, paid, claimed, foreign], enquiries: [{ sellerId: 's', status: 'new' }, { sellerId: 's', status: 'converted' }, { sellerId: 's', status: 'archived' }, { sellerId: 'other', status: 'new' }] };
  const m = metrics(s, 's', 5);
  assert.deepEqual(m.enquiries, { total: 3, new: 1, converted: 1, archived: 1 });
  assert.deepEqual(m.orders, { total: 3, fromEnquiries: 1, draft: 0, approved: 1, awaitingPayment: 0, paid: 1 });
  assert.deepEqual(m.payments, { verified: 1, amountMinor: 9000, currency: 'eur' });
  assert.deepEqual(metrics({ orders: [] }, 's', 5).payments, { verified: 0, amountMinor: 0, currency: 'eur' });
  assert.equal(waWindowOpen({ phone: '33', waLastInbound: t }, t + DAY - 1), true);
  assert.equal(waWindowOpen({ phone: '33', waLastInbound: t }, t + DAY), false);
  assert.equal(waWindowOpen({ waLastInbound: t }, t), false); assert.equal(waWindowOpen({ phone: '33' }, t), false);
});

// ---- HTTP ----
let fake, app, base, dir;
const listen = srv => new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));
const none = { product: null, quantity: null, customization: null, destination: null, unitMinor: null, shippingMinor: null, depositPct: null, leadDays: null };
before(async () => {
  fake = http.createServer((req, res) => { req.resume().on('end', () => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ ...none, product: 'Cotton bags', clarification: '  Combien de sacs souhaitez-vous ?  ', en: 'I would like cotton bags.', ta: 'x', fr: 'Je voudrais des sacs en coton.' }) }] }] })); }); });
  const fakePort = await listen(fake);
  const probe = http.createServer(); const port = await listen(probe); await new Promise(r => probe.close(r));
  base = `http://127.0.0.1:${port}`; dir = mkdtempSync(join(tmpdir(), 'deloa-test-'));
  app = spawn(process.execPath, ['src/server.mjs'], { env: { PATH: process.env.PATH, NODE_ENV: 'test', PORT: String(port), BASE_URL: base, DB_PATH: join(dir, 'test.sqlite'), OPENAI_API_KEY: 'fixture-openai-key', OPENAI_BASE_URL: `http://127.0.0.1:${fakePort}`, WHATSAPP_ENABLED: 'false' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { app.stdout.on('data', d => String(d).includes('Deloa sandbox') && resolve()); app.on('exit', c => reject(new Error('server exited ' + c))); setTimeout(() => reject(new Error('server start timeout')), 8000).unref(); });
});
after(() => { app?.kill(); fake?.close(); if (dir) rmSync(dir, { recursive: true, force: true }); });

function actor() {
  let cookie = '';
  return async (path, body, opt = {}) => {
    const headers = { ...(cookie ? { Cookie: cookie } : {}), ...(body !== undefined ? { Origin: opt.origin || base, 'Content-Type': 'application/json' } : {}) };
    const r = await fetch(base + path, body === undefined ? { headers, redirect: 'manual' } : { method: 'POST', headers, body: JSON.stringify(body) });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: r.status, location: r.headers.get('location'), body: r.status === 302 ? null : await r.json() };
  };
}
const ok = (r, s = 200) => { assert.equal(r.status, s, JSON.stringify(r.body)); return r.body; };
const seller = actor(), buyer = actor(), other = actor(), anon = actor();
const enquiry = { name: 'Claire Martin', email: 'claire@example.test', company: 'Atelier Lyon', country: 'France', language: 'fr', message: 'Bonjour, je voudrais des sacs en coton avec notre logo.', product: 'Sacs en coton', quantity: 100 };
let slug, first, second;

test('HTTP profile: seller only, persistent, public view carries no private data', async () => {
  ok(await seller('/api/signup', { name: 'Kovai Textiles', email: 'seller@example.test', password: 'fixture-pass-1', role: 'seller', language: 'ta' }), 201);
  ok(await buyer('/api/signup', { name: 'Atelier Lyon', email: 'buyer@example.test', password: 'fixture-pass-2', role: 'buyer', language: 'fr' }), 201);
  ok(await other('/api/signup', { name: 'Other', email: 'other@example.test', password: 'fixture-pass-3', role: 'buyer', language: 'en' }), 201);
  let me = ok(await seller('/api/me')); assert.equal(me.profile, null); assert.equal(me.enquiryLink, null); assert.equal(me.sellers[0].slug, null);
  ok(await anon('/api/profile', { businessName: 'Kovai Textiles' }), 401);
  ok(await buyer('/api/profile', { businessName: 'Kovai Textiles' }), 403);
  ok(await seller('/api/profile', { businessName: 'Kovai Textiles' }, { origin: 'https://evil.example' }), 403);
  ok(await seller('/api/profile', { businessName: '' }), 400);
  const saved = ok(await seller('/api/profile', { businessName: 'Kovai Textiles', description: 'Custom cotton bags', city: 'Coimbatore', region: 'Tamil Nadu', country: 'India', products: ['Tote bags'], languages: ['ta', 'en'], minOrder: 50, leadDays: 21 }));
  slug = saved.profile.slug; assert.equal(slug, 'kovai-textiles'); assert.equal(saved.enquiryLink, `${base}/s/kovai-textiles`);
  assert.equal(ok(await seller('/api/profile', { businessName: 'Kovai Textiles Mills', city: 'Coimbatore' })).profile.slug, slug, 'renaming keeps the shared link');
  me = ok(await seller('/api/me')); assert.equal(me.profile.businessName, 'Kovai Textiles Mills'); assert.equal(me.enquiryLink, `${base}/s/${slug}`);
  me = ok(await buyer('/api/me')); assert.equal(me.profile, null); assert.equal(me.enquiryLink, null); assert.equal(me.sellers[0].slug, slug);
  const pub = ok(await anon(`/api/public/sellers/${slug}`)).seller;
  assert.equal(pub.businessName, 'Kovai Textiles Mills'); assert.doesNotMatch(JSON.stringify(pub), /example\.test|password|salt|billing|"id"/);
  ok(await anon('/api/public/sellers/unknown-maker'), 404);
  const go = await anon(`/s/${slug}`); assert.equal(go.status, 302); assert.equal(go.location, `/?seller=${slug}`);
  assert.equal((await anon('/s/unknown-maker')).location, '/');
});

test('HTTP enquiry: anyone with the link can send one; nothing is created beyond the enquiry', async () => {
  ok(await anon(`/api/public/sellers/${slug}/enquiries`, enquiry, { origin: 'https://evil.example' }), 403);
  ok(await anon('/api/public/sellers/unknown-maker/enquiries', enquiry), 404);
  ok(await anon(`/api/public/sellers/${slug}/enquiries`, { ...enquiry, email: 'nope' }), 400);
  first = ok(await anon(`/api/public/sellers/${slug}/enquiries`, enquiry), 201);
  assert.match(first.claimToken, /^[a-f0-9]{64}$/); assert.equal(first.status, 'new'); assert.equal(first.seller.businessName, 'Kovai Textiles Mills');
  second = ok(await anon(`/api/public/sellers/${slug}/enquiries`, { ...enquiry, name: 'Second', message: 'Deuxième demande' }), 201);
  const list = ok(await seller('/api/enquiries')).enquiries;
  assert.equal(list.length, 2); assert.equal(list.find(e => e.id === first.id).email, 'claire@example.test');
  assert.doesNotMatch(JSON.stringify(list), /claimHash|claimToken/); assert.ok(!JSON.stringify(list).includes(first.claimToken));
  assert.equal(ok(await buyer('/api/enquiries')).enquiries.length, 0, 'an unclaimed enquiry belongs to no account');
  ok(await anon('/api/enquiries'), 401);
  assert.equal(ok(await seller('/api/me')).orders.length, 0);
  assert.deepEqual(ok(await seller('/api/metrics')).enquiries, { total: 2, new: 2, converted: 0, archived: 0 });
  ok(await buyer('/api/metrics'), 403);
});

test('HTTP convert: the claim token opens a Living Deal for one buyer, idempotently', async () => {
  ok(await anon(`/api/enquiries/${first.id}/convert`, { claimToken: first.claimToken }), 401);
  ok(await seller(`/api/enquiries/${first.id}/convert`, { claimToken: first.claimToken }), 403);
  ok(await buyer(`/api/enquiries/${first.id}/convert`, { claimToken: 'f'.repeat(64) }), 404);
  ok(await buyer(`/api/enquiries/${first.id}/convert`, {}), 404);
  ok(await buyer(`/api/enquiries/${first.id}/convert`, { claimToken: second.claimToken }), 404);
  const o = ok(await buyer(`/api/enquiries/${first.id}/convert`, { claimToken: first.claimToken }), 201);
  assert.deepEqual([o.status, o.version, o.terms.product, o.terms.quantity, o.terms.destination, o.terms.unitMinor], ['draft', 2, 'Sacs en coton', 100, 'France', null]);
  assert.equal(o.enquiry.message, enquiry.message); assert.deepEqual(o.missing, { buyer: [], seller: ['unitMinor', 'shippingMinor', 'depositPct', 'leadDays'] });
  assert.equal(o.parties.seller.name, 'Kovai Textiles'); assert.equal(o.quote, null);
  assert.equal(ok(await buyer(`/api/enquiries/${first.id}/convert`, {})).id, o.id, 'repeat returns the same order');
  ok(await other(`/api/enquiries/${first.id}/convert`, { claimToken: first.claimToken }), 404); // already claimed: the token is spent
  assert.equal(ok(await buyer('/api/me')).orders.length, 1); assert.equal(ok(await seller('/api/me')).orders[0].id, o.id);
  ok(await other(`/api/orders/${o.id}`), 404);
  assert.equal(ok(await buyer('/api/enquiries')).enquiries[0].orderId, o.id);
  ok(await buyer(`/api/enquiries/${second.id}/archive`, {}), 404);
  assert.equal(ok(await seller(`/api/enquiries/${second.id}/archive`, {})).enquiry.status, 'archived');
  ok(await seller(`/api/enquiries/${second.id}/archive`, {}), 409);
  ok(await other(`/api/enquiries/${second.id}/convert`, { claimToken: second.claimToken }), 409);
  // A signed-in buyer's enquiry is bound to the account; no token is needed and another buyer cannot take it.
  const third = ok(await buyer(`/api/public/sellers/${slug}/enquiries`, { language: 'fr', message: 'Encore une demande' }), 201);
  ok(await other(`/api/enquiries/${third.id}/convert`, { claimToken: third.claimToken }), 404);
  assert.equal(ok(await buyer(`/api/enquiries/${third.id}/convert`, {}), 201).version, 1);
  const m = ok(await seller('/api/metrics'));
  assert.deepEqual(m.enquiries, { total: 3, new: 0, converted: 2, archived: 1 });
  assert.deepEqual(m.orders, { total: 2, fromEnquiries: 2, draft: 2, approved: 0, awaitingPayment: 0, paid: 0 });
  assert.deepEqual(m.payments, { verified: 0, amountMinor: 0, currency: 'eur' });
});

test('HTTP clarification is stored as a question only; reminders need an approved, unpaid agreement', async () => {
  const id = ok(await buyer('/api/me')).orders.find(o => o.version === 2).id;
  let o = ok(await buyer(`/api/orders/${id}/message`, { text: 'Je voudrais des sacs en coton.' }));
  const msg = o.messages.at(-1);
  assert.equal(msg.clarification, 'Combien de sacs souhaitez-vous ?'); assert.deepEqual(msg.proposal, { product: 'Cotton bags' });
  assert.equal(o.version, 2, 'neither the proposal nor the clarification changes the agreement'); assert.equal(o.terms.product, 'Sacs en coton');
  ok(await seller(`/api/orders/${id}/remind`, {}), 409);
  o = ok(await seller(`/api/orders/${id}/terms`, { version: 2, patch: { unitMinor: 250, shippingMinor: 4000, depositPct: 30, leadDays: 21 } }));
  ok(await buyer(`/api/orders/${id}/approve`, { version: o.version })); ok(await seller(`/api/orders/${id}/approve`, { version: o.version }));
  ok(await buyer(`/api/orders/${id}/remind`, {}), 403); ok(await other(`/api/orders/${id}/remind`, {}), 404);
  o = ok(await seller(`/api/orders/${id}/remind`, {}));
  assert.equal(o.status, 'approved'); assert.equal(o.payment, null); assert.equal(o.reminders.length, 1); assert.equal(o.reminders[0].channel, 'in_app');
  ok(await seller(`/api/orders/${id}/remind`, {}), 429);
  assert.equal(ok(await buyer(`/api/orders/${id}`)).reminders.length, 1);
  assert.equal(ok(await seller('/api/metrics')).orders.approved, 1);
});

// ---- listing assistant: model output is a draft; unsupported claims are refused ----
import { checkListing } from '../src/providers.mjs';
test('listing draft: link inserted, unsupported price or certification claims refused', () => {
  const facts = { businessName: 'Kovai Textiles', product: 'Cotton tote bags', minimumOrderUnits: 50 }, link = 'http://x/s/kovai-textiles';
  const ok = { title: 'Custom cotton tote bags', description: 'Made to order in Coimbatore.', channels: [{ name: 'B2B marketplaces', reason: 'Buyers search by product type.' }, { name: '', reason: 'dropped' }], enquiryCopy: 'Send us your enquiry: {LINK}' };
  const d = checkListing(ok, facts, link);
  assert.equal(d.enquiryCopy, 'Send us your enquiry: ' + link); assert.equal(d.channels.length, 1);
  assert.ok(checkListing({ ...ok, enquiryCopy: 'Write to us.' }, facts, link).enquiryCopy.endsWith('\n' + link));
  for (const bad of [{ ...ok, description: 'Only €2.50 per bag.' }, { ...ok, title: 'GOTS certified tote bags' }, { ...ok, description: 'From 200 rupees each.' }, { ...ok, channels: [] }, { ...ok, title: '' }, null])
    assert.throws(() => checkListing(bad, facts, link), { status: 502 });
  assert.equal(checkListing({ ...ok, title: 'GOTS certified tote bags' }, { ...facts, about: 'GOTS certified unit' }, link).title, 'GOTS certified tote bags', 'a claim present in the profile is allowed');
});
test('HTTP listing: seller with a profile product only', async () => {
  ok(await anon('/api/listing', {}), 401); ok(await buyer('/api/listing', {}), 403);
  ok(await seller('/api/listing', {}), 409); // this profile was last saved with no products: nothing to write about
  ok(await seller('/api/profile', { businessName: 'Kovai Textiles Mills', products: ['Tote bags'] }));
  ok(await seller('/api/listing', { product: 'Silk sarees' }), 400); ok(await seller('/api/listing', { language: 'de' }), 400);
});
