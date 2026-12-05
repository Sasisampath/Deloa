// Sales lifecycle rules around the Living Deal: manufacturer profile, public enquiries,
// missing-field hints, payment reminders and metrics. Pure functions: no I/O, no provider calls.
// Nothing here can approve terms, set a price or mark a payment.
import {randomUUID} from 'node:crypto';
import {need, newOrder, changeTerms, FIELDS} from './domain.mjs';

export const LANGS = ['en', 'fr', 'ta'];
const DAY = 86400000;
const line = (v, max) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
const optInt = (v, min, max, name) => { if (v === null || v === undefined) return null; need(Number.isSafeInteger(v) && v >= min && v <= max, `Invalid ${name}`); return v; };

export function slugify(name) {
  return String(name).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
}

// The slug is chosen once and then kept, so a link that has been shared never breaks when the profile is edited.
export function cleanProfile(b, previous, slugTaken, suffix = () => randomUUID().slice(0, 4)) {
  need(b && typeof b === 'object', 'Invalid profile');
  const businessName = line(b.businessName, 80); need(businessName.length >= 2, 'Business name required');
  const list = (v, n, max, name) => { need(v === undefined || v === null || Array.isArray(v), `Invalid ${name}`); return [...new Set((v || []).map(x => line(x, max)).filter(Boolean))].slice(0, n); };
  const languages = list(b.languages, 3, 2, 'languages'); need(languages.every(l => LANGS.includes(l)), 'Invalid languages');
  let slug = previous?.slug;
  if (!slug) { const named = slugify(businessName); slug = named || 'maker'; if (!named || slug.length < 3 || slugTaken(slug)) slug = `${slug}-${suffix()}`; }
  return {
    slug, businessName, description: line(b.description, 600), city: line(b.city, 80), region: line(b.region, 80), country: line(b.country, 80),
    products: list(b.products, 12, 80, 'products'), languages,
    minOrder: optInt(b.minOrder, 1, 100000, 'minimum order'), leadDays: optInt(b.leadDays, 1, 365, 'lead time'), updatedAt: Date.now(),
  };
}

// What an anonymous visitor may see. Never the email, account id or billing state.
export const publicProfile = p => p ? { slug: p.slug, businessName: p.businessName, description: p.description, city: p.city, region: p.region, country: p.country, products: p.products, languages: p.languages, minOrder: p.minOrder, leadDays: p.leadDays } : null;

// An enquiry is what the visitor typed, stored as typed. It is not translated or interpreted here.
export function newEnquiry(seller, b, viewer, claimHash) {
  need(b && typeof b === 'object', 'Invalid enquiry');
  const buyer = viewer?.role === 'buyer' ? viewer : null;
  const name = line(b.name, 80) || buyer?.name || '', email = (line(b.email, 200) || buyer?.email || '').toLowerCase();
  need(name, 'Name required'); need(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Valid email required');
  need(LANGS.includes(b.language), 'Invalid language');
  const message = typeof b.message === 'string' ? b.message.trim() : ''; need(message && message.length <= 2000, 'Enter a message up to 2000 characters');
  return {
    id: randomUUID(), sellerId: seller.id, buyerId: buyer?.id || null, name, email, company: line(b.company, 80), country: line(b.country, 80),
    language: b.language, message, product: line(b.product, 300), quantity: optInt(b.quantity, 1, 100000, 'quantity'),
    status: 'new', source: 'link', claimHash, orderId: null, at: Date.now(),
  };
}

// Turns an enquiry into a Living Deal for the buyer who owns it: the signed-in buyer who sent it, or whoever holds its claim token.
// Only what the buyer typed into the structured fields is prefilled, through the same rule as any buyer edit.
export function convertEnquiry(e, buyer, claimHash) {
  need(buyer.role === 'buyer', 'Sign in as a buyer to continue this enquiry', 403);
  need(e.buyerId ? e.buyerId === buyer.id : !!claimHash && claimHash === e.claimHash, 'Enquiry not found', 404);
  need(e.status === 'new', 'Enquiry is no longer open', 409);
  const o = newOrder(buyer.id, e.sellerId);
  changeTerms(o, 'buyer', { product: e.product || null, quantity: e.quantity, destination: e.country === 'France' ? 'France' : null });
  o.enquiry = { id: e.id, message: e.message, language: e.language, at: e.at };
  Object.assign(e, { status: 'converted', buyerId: buyer.id, orderId: o.id, convertedAt: Date.now() });
  return o;
}

export function archiveEnquiry(e, seller) {
  need(e.sellerId === seller.id, 'Enquiry not found', 404); need(e.status === 'new', 'Enquiry is no longer open', 409);
  e.status = 'archived'; e.archivedAt = Date.now();
}

// Terms each side still has to supply before the agreement can be approved. Customization is optional.
export const missing = o => Object.fromEntries(Object.entries(FIELDS).map(([role, keys]) => [role, keys.filter(k => k !== 'customization' && (o.terms[k] === null || o.terms[k] === ''))]));

// A seller may nudge the buyer about an approved, unpaid deposit: at most once a day and three times per order.
export function remind(o, role, now = Date.now()) {
  need(role === 'seller', 'Only the manufacturer sends payment reminders', 403);
  need(['approved', 'checkout_creating', 'checkout_open'].includes(o.status), 'Reminders are for approved agreements awaiting the deposit', 409);
  o.reminders ||= [];
  need(o.reminders.length < 3, 'Reminder limit reached for this order', 409);
  need(!o.reminders.length || now - o.reminders.at(-1).at >= DAY, 'One reminder per day', 429);
  const r = { id: randomUUID(), at: now, version: o.version, channel: 'in_app' }; o.reminders.push(r); o.revision++; return r;
}

// WhatsApp allows free-form business messages only within 24 hours of the user's last message.
export const waWindowOpen = (user, now = Date.now()) => !!(user?.phone && user.waLastInbound && now - user.waLastInbound < DAY);

// Counts taken from stored records only. "Verified" means Stripe confirmed the session and the order is paid.
export function metrics(s, sellerId, now = Date.now()) {
  const es = (s.enquiries || []).filter(e => e.sellerId === sellerId), os = s.orders.filter(o => o.sellerId === sellerId);
  const n = (xs, f) => xs.filter(f).length, paid = os.filter(o => o.status === 'paid' && o.payment);
  return {
    enquiries: { total: es.length, new: n(es, e => e.status === 'new'), converted: n(es, e => e.status === 'converted'), archived: n(es, e => e.status === 'archived') },
    orders: { total: os.length, fromEnquiries: n(os, o => !!o.enquiry), draft: n(os, o => o.status === 'draft'), approved: n(os, o => o.status === 'approved'), awaitingPayment: n(os, o => ['checkout_creating', 'checkout_open'].includes(o.status)), paid: paid.length },
    payments: { verified: paid.length, amountMinor: paid.reduce((a, o) => a + o.payment.amount, 0), currency: 'eur' },
    generatedAt: now,
  };
}
