import {randomUUID} from 'node:crypto';
export const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
export const need=(condition,message,status=400)=>{if(!condition)fail(message,status)};
const clean=(s,max=300)=>typeof s==='string'?s.trim().slice(0,max):'';
export function newOrder(buyer,seller){return {id:randomUUID(),buyerId:buyer,sellerId:seller,version:1,revision:1,status:'draft',terms:{product:'',quantity:null,customization:'',destination:'',unitMinor:null,shippingMinor:null,depositPct:null,leadDays:null,currency:'eur'},approvals:{buyer:null,seller:null},messages:[],history:[],checkout:null,payment:null};}
export function roleOf(o,user){if(o.buyerId===user.id)return 'buyer';if(o.sellerId===user.id)return 'seller';fail('Order not found',404)}
export function editable(o){need(['draft','approved'].includes(o.status),'Close or reconcile the checkout before changing terms',409)}
function num(v,min,max,name){need(Number.isSafeInteger(v)&&v>=min&&v<=max,`Invalid ${name}`);return v}
export function changeTerms(o,role,patch){editable(o);const allowed=role==='buyer'?['product','quantity','customization','destination']:['unitMinor','shippingMinor','depositPct','leadDays'];const next={...o.terms};for(const k of allowed){const v=patch[k];if(v===null||v===undefined)continue; if(k==='quantity')next[k]=num(v,1,100000,k);else if(k==='unitMinor')next[k]=num(v,1,1000000,k);else if(k==='shippingMinor')next[k]=num(v,0,10000000,k);else if(k==='depositPct')next[k]=num(v,1,100,k);else if(k==='leadDays')next[k]=num(v,1,365,k);else if(k==='destination'){need(['France'].includes(v),'This MVP supports France only');next[k]=v}else next[k]=clean(v);}
// Buyer changes invalidate the seller's commercial offer, not just its approval.
if(JSON.stringify(next)===JSON.stringify(o.terms))return false;
if(role==='buyer'){for(const k of ['unitMinor','shippingMinor','depositPct','leadDays'])next[k]=null;}
o.history.push({version:o.version,terms:o.terms,approvals:o.approvals});o.terms=next;o.version++;o.revision++;o.approvals={buyer:null,seller:null};o.status='draft';o.checkout=null;return true;}
export function totals(o){const t=o.terms;need(t.product&&t.quantity&&t.destination&&t.unitMinor&&Number.isInteger(t.shippingMinor)&&t.depositPct&&t.leadDays,'Complete product, quantity, destination, price, shipping, deposit and lead time first');const total=t.quantity*t.unitMinor+t.shippingMinor;const deposit=Math.round(total*t.depositPct/100);need(deposit>=50&&deposit<=99999999,'Deposit outside MVP charge limits');return {total,deposit,currency:t.currency};}
export function approve(o,role,version){editable(o);need(o.version===version,'Agreement changed; review again',409);totals(o);o.approvals[role]=version;o.revision++;o.status=o.approvals.buyer===version&&o.approvals.seller===version?'approved':'draft';}
export function beginCheckout(o){need(o.status==='approved','Both parties must approve the current agreement',409);const money=totals(o);o.checkout={attempt:randomUUID(),version:o.version,...money,id:null,url:null};o.status='checkout_creating';o.revision++;return o.checkout;}
export function attachCheckout(o,s){need(o.checkout&&s.metadata?.order_id===o.id&&s.metadata?.attempt===o.checkout.attempt&&s.metadata?.version===String(o.version),'Session metadata mismatch',409);need(s.livemode===false&&s.amount_total===o.checkout.deposit&&s.currency===o.checkout.currency,'Session amount or mode mismatch',409);if(o.status==='paid')return;need(['checkout_creating','checkout_open'].includes(o.status),'Unexpected checkout state',409);o.checkout.id=s.id;o.checkout.url=s.url;o.status='checkout_open';o.revision++;}
export function applyStripe(o,s){need(s.livemode===false&&s.metadata?.order_id===o.id&&s.metadata?.version===String(o.version)&&s.metadata?.attempt===o.checkout?.attempt,'Unmatched payment',409);need(!o.checkout.id||o.checkout.id===s.id,'Wrong session',409);need(s.amount_total===o.checkout.deposit&&s.currency===o.checkout.currency,'Wrong payment amount',409);if(o.status==='paid')return;if(s.payment_status==='paid'){need(['checkout_creating','checkout_open'].includes(o.status),'Unexpected paid event',409);o.checkout.id=s.id;o.checkout.url=null;o.payment={sessionId:s.id,paymentIntent:s.payment_intent,amount:s.amount_total,currency:s.currency};o.status='paid';o.revision++;}else if(s.status==='expired'){need(['checkout_creating','checkout_open'].includes(o.status),'Unexpected expiry',409);o.checkout=null;o.status='approved';o.revision++;}}

// ---- Added for the hackathon MVP: quotation, role-scoped proposals, failed payments, SaaS billing ----
export const FIELDS = {
  buyer: ['product', 'quantity', 'customization', 'destination'],
  seller: ['unitMinor', 'shippingMinor', 'depositPct', 'leadDays'],
};

// Keep only the fields this role may propose. AI output is untrusted: a buyer message can never carry a price.
export function ownProposal(role, result) {
  return Object.fromEntries(FIELDS[role].filter(k => result?.[k] !== null && result?.[k] !== undefined).map(k => [k, result[k]]));
}

// Server-computed quotation in integer cents. Returns null until quantity and commercial terms exist.
export function quote(o) {
  const t = o.terms;
  if (!(t.quantity && t.unitMinor && Number.isInteger(t.shippingMinor) && t.depositPct)) return null;
  const goods = t.quantity * t.unitMinor, total = goods + t.shippingMinor, deposit = Math.round(total * t.depositPct / 100);
  return {
    number: `DL-${o.id.slice(0, 8).toUpperCase()}-V${o.version}`, version: o.version,
    goods, shipping: t.shippingMinor, total, deposit, balance: total - deposit, currency: t.currency,
    complete: !!(t.product && t.destination && t.leadDays),
  };
}

// A delayed payment method failed after Checkout completed: reopen the approved agreement, never mark paid.
export function failCheckout(o, s) {
  need(s.livemode === false && s.metadata?.order_id === o.id && s.metadata?.attempt === o.checkout?.attempt, 'Unmatched payment', 409);
  if (o.status === 'paid') return;
  need(['checkout_creating', 'checkout_open'].includes(o.status), 'Unexpected failure event', 409);
  o.lastFailure = { sessionId: s.id, version: o.version };
  o.checkout = null; o.status = 'approved'; o.revision++;
}

// Deloa's own revenue: a subscription paid by the exporter, never taken from the buyer's deposit.
const pendingBilling = b => !!b && ['checkout_creating', 'checkout_open'].includes(b.status);
export function beginBilling(u, plan) {
  need(u.role === 'seller', 'The exporter plan is for manufacturers', 403);
  need(u.billing?.status !== 'active', 'Exporter plan already active', 409);
  if (pendingBilling(u.billing)) return u.billing;
  u.billing = { status: 'checkout_creating', attempt: randomUUID(), amount: plan.amount, currency: plan.currency, interval: plan.interval, id: null, url: null, subscriptionId: null, customerId: null };
  return u.billing;
}
function billingMatch(u, s) {
  need(s.livemode === false && s.mode === 'subscription' && s.metadata?.kind === 'saas_subscription' && s.metadata?.user_id === u.id && s.metadata?.attempt === u.billing?.attempt, 'Unmatched subscription session', 409);
  need(!u.billing.id || u.billing.id === s.id, 'Wrong session', 409);
  need(s.amount_total === u.billing.amount && s.currency === u.billing.currency, 'Wrong subscription amount', 409);
}
export function attachBilling(u, s) {
  billingMatch(u, s);
  if (u.billing.status === 'active') return;
  need(pendingBilling(u.billing), 'Unexpected billing state', 409);
  u.billing.id = s.id; u.billing.url = s.url; u.billing.status = 'checkout_open';
}
const ref = v => typeof v === 'string' ? v : v?.id ?? null;
export function applyBilling(u, s) {
  billingMatch(u, s);
  if (u.billing.status === 'active') return;
  need(pendingBilling(u.billing), 'Unexpected billing state', 409);
  if (s.status === 'complete' && s.payment_status === 'paid') {
    Object.assign(u.billing, { status: 'active', id: s.id, url: null, subscriptionId: ref(s.subscription), customerId: ref(s.customer) });
  } else if (s.status === 'expired') {
    u.billing = null;
  }
}
export function endBilling(u, subscriptionId) {
  if (u.billing?.status === 'active' && u.billing.subscriptionId === subscriptionId) u.billing.status = 'canceled';
}
