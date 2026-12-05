// Deloa — The Living Deal. Every visual state below, including the character, is rendered from server data;
// animations run only when a newer server revision differs from the one already on screen.
const $ = id => document.getElementById(id);
const I = window.FO_I18N;
const BUYER_FIELDS = ['product', 'quantity', 'customization', 'destination'];
const SELLER_FIELDS = ['unitMinor', 'shippingMinor', 'depositPct', 'leadDays'];
const LOCKED = ['checkout_creating', 'checkout_open'];

let lang = ['fr', 'ta'].find(l => (navigator.language || '').startsWith(l)) || 'en';
let me = null, caps = null, active = null, last = null, loginMode = false, busy = false, refreshing = false;
let authSource = 'marketing', buyerIdentity = null;
let chromeSig = '', editorKey = '', recorder = null, returnHandled = false;
// Character inputs. Each one is set only by a real event: an in-flight request, a failed request, a server revision.
let view = 'loading', flight = '', problem = '', info = '', voided = null;
const seen = new Map(); // order id -> Set of message ids already shown

const t = (key, vars = {}) => (I[lang][key] ?? I.en[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const locale = () => ({ fr: 'fr-FR', ta: 'ta-IN', en: 'en-IE' })[lang];
const money = n => new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR' }).format(n / 100);
const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text !== undefined) x.textContent = text; return x; };

// ---------- motion (Motion for JavaScript, vendored in /vendor/motion.js; MIT) ----------
// One engine, shared tokens. Everything stays visible if Motion is missing or the visitor prefers reduced motion.
const M = window.Motion, motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
let moving = !!M && !motionPreference.matches;
motionPreference.addEventListener('change', () => {
  moving = !!M && !motionPreference.matches;
  document.documentElement.classList.toggle('motion', moving);
});
const SPRING = { type: 'spring', stiffness: 320, damping: 26 }, SOFT = { type: 'spring', stiffness: 150, damping: 20 };
if (moving) document.documentElement.classList.add('motion');
// Transform and opacity entrance with a stagger (pattern adapted from Magic UI "blur fade" / "animated list", MIT).
function enter(nodes, { y = 16, gap = 0.07, delay = 0, spring = SOFT } = {}) {
  nodes = [...nodes].filter(n => n && !n.hidden); if (!moving || !nodes.length) return;
  M.animate(nodes, { opacity: [0, 1], y: [y, 0] }, { ...spring, delay: M.stagger(gap, { startDelay: delay }) });
}
// Number ticker (pattern adapted from Magic UI "number ticker", MIT): the final text is set first, the count is decoration.
function button(text, fn, cls = 'btn') {
  const b = el('button', cls, text);
  b.type = 'button';
  b.onclick = () => run(fn);
  return b;
}
function notice(text, kind = 'info') {
  problem = kind === 'error' ? text || '' : '';
  info = kind === 'error' ? '' : text || '';
  $('autherror').textContent = view === 'auth' ? problem : '';
  $('dashboard-feedback').textContent = view === 'app' && $('dash-deals').hidden ? problem || info : '';
  $('deal-alert').textContent = view === 'app' && !$('dash-deals').hidden ? problem : '';
  companion();
}
function setView(v) {
  view = v; document.body.dataset.view = v;
  const section = { app: 'workspace', profile: 'landing' }[v] || v;
  for (const id of ['marketing', 'public-enquiry', 'landing', 'auth', 'workspace']) $(id).hidden = id !== section;
  for (const n of document.querySelectorAll('[data-show]')) n.hidden = !n.dataset.show.split(' ').includes(v);
  if (v !== 'app') window.scrollTo(0, 0);
  document.querySelector('.scrollport').scrollTop = 0;
  if (v === 'landing') profile.welcome();
  if (v === 'auth') syncAuthViewport();
}

// ---------- the character ----------
function companion() {
  if (view !== 'app' || !me) return;
  const o = last, role = me.role, has = !!(caps && caps.orders.length);
  let state = 'idle', text = '';
  if (recorder?.state === 'recording') { state = 'listening'; text = t('m_listening'); }
  else if (flight) { state = 'working'; text = flight; }
  else if (problem) { state = 'attention'; text = problem; }
  else if (!o) text = !has ? t(role === 'buyer' ? (caps?.sellers.length ? 'noDealsBuyer' : 'waitSeller') : 'noDealsSeller') : t('m_idle');
  else {
    const name = o.parties[role === 'buyer' ? 'seller' : 'buyer'].name || t(role === 'buyer' ? 'seller' : 'buyer'), q = o.quote, tm = o.terms, v = o.version;
    if (o.status === 'paid') { state = 'agreed'; text = t('m_paid', { amount: money(o.payment.amount) }); }
    else if (o.status === 'approved' && o.lastFailure?.version === v) { state = 'attention'; text = t('failed'); }
    else if (voided === o.revision) { state = 'attention'; text = t('resetNote'); }
    else if (o.status === 'approved') { state = 'agreed'; text = t(role === 'buyer' ? 'm_readyBuyer' : 'm_readySeller', { v, name }); }
    else if (LOCKED.includes(o.status)) { state = 'agreed'; text = t(role === 'buyer' ? 'locked' : 'buyerPaying'); }
    else if (o.messages.some(m => m.role === role && !m.appliedVersion && m.version === v && Object.keys(m.proposal || {}).length)) { state = 'reviewing'; text = t('m_apply'); }
    else if (q?.complete && o.approvals[role] !== v) { state = 'reviewing'; text = t('m_review', { v }); }
    else if (q?.complete) text = t('waitingOther', { name });
    else if (role === 'buyer' && !(tm.product && tm.quantity && tm.destination)) text = t('m_needReq');
    else if (role === 'seller' && tm.product && tm.quantity && tm.destination) text = t('m_needQuote');
    else text = t('m_waitOther', { name });
    if (info) text = info;
  }
  if (!o && info) text = info;
  const m = $('mascot'), paid = o?.status === 'paid' && state === 'agreed';
  if (m.dataset.state !== state) m.dataset.state = state;
  const line = $('notice'); if (line.textContent !== text) line.textContent = text;
  line.className = 'small mb-3 ' + (state === 'attention' ? 'text-danger-emphasis' : paid ? 'text-success-emphasis' : 'text-secondary');
  const box = $('companion');
  box.hidden = !text || (!o && !info && !problem);
  box.dataset.state = state;
}

async function api(path, body, rawType) {
  const options = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': rawType || 'application/json' }, body: rawType ? body : JSON.stringify(body) };
  const r = await fetch('/api/' + path, options);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Request failed'), { status: r.status });
  return j;
}
async function run(fn) {
  if (busy) return; busy = true; notice(''); document.body.classList.add('busy');
  try { await fn(); } catch (e) { notice(e.message, 'error'); } finally { busy = false; flight = ''; document.body.classList.remove('busy'); companion(); }
}

function applyStatic() {
  document.documentElement.lang = lang;
  for (const n of document.querySelectorAll('[data-i18n]')) n.textContent = t(n.dataset.i18n);
  for (const n of document.querySelectorAll('[data-i18n-placeholder]')) n.placeholder = t(n.dataset.i18nPlaceholder);
  $('authheading').textContent = t(loginMode ? 'authWelcomeBack' : 'authCreate');
  $('authlead').textContent = t(loginMode ? 'authSignInLead' : 'authCreateLead');
  $('auth-submit').textContent = t(loginMode ? 'signin' : 'authCreate');
  $('auth-alternate-prompt').textContent = t(loginMode ? 'authNewPrompt' : 'authRegisteredPrompt');
  $('toggle').textContent = t(loginMode ? 'authGetStarted' : 'signin');
  setPasswordVisibility($('auth-password').type === 'text');
  for (const n of document.querySelectorAll('[data-money]')) n.textContent = money(+n.dataset.money);
  for (const n of document.querySelectorAll('[data-units]')) n.textContent = t('units', { n: new Intl.NumberFormat(locale()).format(+n.dataset.units) });
  for (const b of document.querySelectorAll('.pill[data-lang]')) b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
  $('scene-language').value = lang;
  $('authform').elements.language.value = lang;
  setRecordLabel(); companion();
}

// ---------- formatting ----------
function show(key, v) {
  if (v === null || v === undefined || v === '') return null;
  if (key === 'unitMinor' || key === 'shippingMinor') return money(v);
  if (key === 'quantity') return t('units', { n: new Intl.NumberFormat(locale()).format(v) });
  if (key === 'depositPct') return v + '\u00a0%';
  if (key === 'leadDays') return t('days', { n: v });
  return String(v);
}
function parseEuro(text) { // exact integer cents, no floating point
  const m = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(String(text).trim());
  if (!m) throw new Error(t('badMoney'));
  return Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0'));
}
const euroInput = cents => cents === null || cents === undefined ? '' : `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
const agreedNow = o => o.approvals.buyer === o.version && o.approvals.seller === o.version;

// ---------- the deal ----------
function showDeal(o) {
  const prior = last && last.id === o.id ? last : null;
  last = o;
  const role = me.role, other = role === 'buyer' ? 'seller' : 'buyer';
  const otherName = o.parties[other].name || t(other);
  const editable = ['draft', 'approved'].includes(o.status), q = o.quote, tm = o.terms;
  $('deal').hidden = false;
  const source = $('deal-enquiry-source');
  source.hidden = !o.enquiry;
  source.replaceChildren();
  if (o.enquiry) {
    const original = el('p', 'dash-enquiry-message', o.enquiry.message);
    original.lang = o.enquiry.language;
    source.append(el('h2', 'card-title', 'Original enquiry'), original);
    if (role === 'buyer' && editable) source.append(button('Use enquiry in composer', () => {
      const input = $('message');
      if (!input.value) input.value = o.enquiry.message;
      setPane('talk');
      input.focus();
    }, 'btn btn-sm mt-2'));
  }
  $('deal-seller').textContent = o.parties.seller.name || t('seller');
  $('deal-buyer').textContent = o.parties.buyer.name || t('buyer');
  $('version').textContent = t('version', { v: o.version });
  $('quoteno').textContent = q ? t('quoteNo', { n: q.number }) : '';
  $('tabstate').textContent = t('s_' + o.status);
  $('pane-deal').dataset.status = o.status;

  const paymentVerified = o.status === 'paid' && Boolean(o.payment);
  const done = [!!(tm.product && tm.quantity && tm.destination), !!q?.complete,
    ['approved', ...LOCKED, 'paid'].includes(o.status), paymentVerified];
  const now = done.indexOf(false);
  $('rail').replaceChildren(...done.map((complete, index) => {
    const label = index === 3 && !paymentVerified ? t('stepDeposit') : t('step' + (index + 1));
    const li = el('li', 'step-item' + (index === now ? ' active' : ''), label);
    if (index === now) li.setAttribute('aria-current', 'step');
    else if (complete) li.setAttribute('aria-label', label + ' ✓');
    return li;
  }));

  function termRows(terms) {
    return [...BUYER_FIELDS, ...SELLER_FIELDS].map(key => {
      const row = el('tr');
      const heading = el('th', 'text-secondary', t(key));
      heading.scope = 'row';
      row.append(heading, el('td', 'dash-break', show(key, terms[key]) ?? t('pending')));
      return row;
    });
  }
  $('terms').replaceChildren(...termRows(tm));

  const quote = $('quote');
  quote.replaceChildren();
  if (q) {
    const line = (label, key, total = false) => {
      const row = el('tr', total ? 'fw-bold' : '');
      row.append(el('td', 'text-end', label), el('td', 'text-end', money(q[key])));
      return row;
    };
    quote.append(
      line(`${t('goods')} · ${new Intl.NumberFormat(locale()).format(tm.quantity)} × ${money(tm.unitMinor)}`, 'goods'),
      line(t('shippingMinor'), 'shipping'),
      line(t('total'), 'total', true),
      line(`${t(o.status === 'paid' ? 'depositPct' : 'depositDue')} · ${tm.depositPct}\u00a0%`, 'deposit', true),
      line(t('balance'), 'balance'));
  }

  const history = (o.history || []).filter(revision => revision.version !== o.version).slice().reverse();
  $('deal-history').hidden = !history.length;
  $('deal-history-content').replaceChildren(...history.map(revision => {
    const disclosure = el('details', 'mb-2');
    const previous = el('table', 'table table-sm table-vcenter mb-0');
    const body = el('tbody');
    body.append(...termRows(revision.terms));
    previous.append(body);
    const approvals = ['buyer', 'seller'].map(party => t(party) + ' · ' + t(revision.approvals?.[party] === revision.version ? 'approved' : 'notYet'));
    disclosure.append(el('summary', 'fw-semibold', t('version', { v:revision.version })), previous, el('p', 'text-secondary small mb-0', approvals.join(' / ')));
    return disclosure;
  }));

  const agreed = agreedNow(o);
  $('seals').replaceChildren(...['buyer', 'seller'].map(party => {
    const yes = o.approvals[party] === o.version;
    const col = el('div', 'col-12 col-sm-6');
    const details = el('div', 'border rounded p-3 h-100');
    details.append(el('div', 'subheader', t(party)), el('div', 'fw-semibold mb-1', o.parties[party].name || t(party)),
      el('span', `badge ${yes ? 'bg-success-lt text-success-emphasis' : 'bg-warning-lt text-warning-emphasis'}`, t(yes ? 'approved' : 'notYet')));
    col.append(details);
    return col;
  }));
  const reset = !!prior && prior.version !== o.version && !!(prior.approvals.buyer || prior.approvals.seller);
  $('resetnote').hidden = !reset; $('resetnote').textContent = reset ? t('resetNote') : '';
  if (reset) voided = o.revision;

  const status = $('status');
  status.replaceChildren();
  if (paymentVerified) {
    const receipt = el('div', 'alert alert-success');
    receipt.dataset.receipt = 'verified';
    receipt.append(el('div', 'fw-bold', t('paid')), el('div', '', t('paidBy', { amount:money(o.payment.amount) })),
      el('div', 'small dash-break', t('ref', { id:o.payment.sessionId })));
    status.append(receipt);
  } else if (LOCKED.includes(o.status)) status.append(el('p', 'alert alert-info', t(role === 'buyer' ? (o.status === 'checkout_creating' ? 'creating' : 'locked') : 'buyerPaying')));
  else if (o.status === 'approved' && o.lastFailure?.version === o.version) status.append(el('p', 'alert alert-warning', t('failed')));
  else if (agreed) status.append(el('p', 'alert alert-success', t('agreed', { v:o.version })));
  else if (o.status === 'draft' && !q?.complete) status.append(el('p', 'alert alert-info', t('incomplete')));
  else if (o.status === 'draft' && o.approvals[role] === o.version) status.append(el('p', 'alert alert-info', `${t('youApproved', { v:o.version })} ${t('waitingOther', { name:otherName })}`));

  const actions = $('actions');
  actions.replaceChildren();
  if (editable && q?.complete && o.approvals[role] !== o.version) actions.append(button(t('approve', { v:o.version }), () => update('approve', { version:o.version }), 'btn btn-primary'));
  if (role === 'buyer' && (o.status === 'approved' || LOCKED.includes(o.status))) {
    actions.append(button(o.status === 'approved' ? t('pay', { amount:money(q.deposit) }) : t('resume'), async () => {
      const updated = await update('checkout', {});
      if (updated.checkout?.url) location.assign(updated.checkout.url);
    }, 'btn btn-primary pay'));
  }
  if (o.checkout?.id && LOCKED.includes(o.status)) {
    actions.append(button(t('refresh'), () => update('reconcile', {})));
    if (role === 'buyer') actions.append(button(t('close'), () => update('expire', {})));
  }
  if (q) {
    const print = el('button', 'btn', t('print'));
    print.type = 'button';
    print.onclick = () => window.print();
    actions.append(print);
  }

  renderEditor(o, editable);
  renderMessages(o, editable, otherName);
  $('composer').hidden = !editable;
  $('lockednote').hidden = editable; $('lockednote').textContent = editable ? '' : t(o.status === 'paid' ? 'paid' : 'locked');

  // On a phone, bring the agreement forward when the server changed its version or status.
  if (prior && (prior.version !== o.version || prior.status !== o.status)) setPane('deal');
  companion();
}

function renderEditor(o, editable) {
  const key = `${o.id}:${o.version}:${editable}:${lang}`;
  const box = $('editor'), f = $('termsform');
  box.hidden = !editable;
  if (key === editorKey || f.contains(document.activeElement)) return; // never wipe a form someone is typing in
  editorKey = key; f.replaceChildren();
  if (!editable) return;
  const isBuyer = me.role === 'buyer', tm = o.terms;
  $('editorsum').textContent = t(isBuyer ? 'editBuyer' : 'editSeller');
  box.open = isBuyer ? !tm.product : !!(tm.product && tm.quantity) && !tm.unitMinor;
  const field = (name, label, value, attrs = {}) => {
    const field = el('label', 'col-12 col-sm-6');
    const input = el('input', 'form-control');
    input.name = name;
    input.value = value ?? '';
    Object.assign(input, attrs);
    field.append(el('span', 'form-label', label), input);
    return field;
  };
  const grid = el('div', 'row g-3');
  if (isBuyer) {
    const dest = el('label', 'col-12 col-sm-6'); const sel = el('select', 'form-select'); sel.name = 'destination';
    for (const [v, text] of [['', '—'], ['France', 'France']]) { const op = el('option', '', text); op.value = v; sel.append(op); }
    sel.value = tm.destination || ''; dest.append(el('span', 'form-label', t('destination')), sel);
    grid.append(field('product', t('product'), tm.product, { maxLength: 300 }), field('quantity', t('quantity'), tm.quantity, { type: 'number', min: '1', max: '100000', step: '1', inputMode: 'numeric' }), field('customization', t('customization'), tm.customization, { maxLength: 300 }), dest);
  } else {
    grid.append(field('unitMinor', t('unitEur'), euroInput(tm.unitMinor), { inputMode: 'decimal', placeholder: '2.50' }), field('shippingMinor', t('shipEur'), euroInput(tm.shippingMinor), { inputMode: 'decimal', placeholder: '50.00' }), field('depositPct', t('depositField'), tm.depositPct, { type: 'number', min: '1', max: '100', step: '1', inputMode: 'numeric' }), field('leadDays', t('leadField'), tm.leadDays, { type: 'number', min: '1', max: '365', step: '1', inputMode: 'numeric' }));
  }
  const save = el('button', 'btn btn-primary mt-3', t('save')); save.type = 'submit';
  f.append(grid, save);
  f.onsubmit = e => {
    e.preventDefault();
    run(async () => {
      const patch = {};
      for (const [k, v] of new FormData(f)) {
        if (v === '') continue;
        patch[k] = k.endsWith('Minor') ? parseEuro(v) : ['quantity', 'depositPct', 'leadDays'].includes(k) ? Number(v) : v;
      }
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      await update('terms', { version: o.version, patch });
    });
  };
}

function renderMessages(o, editable, otherName) {
  const box = $('messages'), known = seen.get(o.id), fresh = new Set();
  if (known) for (const m of o.messages) if (!known.has(m.id)) fresh.add(m.id);
  seen.set(o.id, new Set(o.messages.map(m => m.id)));
  box.replaceChildren();
  if (!o.messages.length) box.append(el('p', 'text-secondary mb-0', t('talkEmpty')));
  for (const m of o.messages) {
    const mine = m.role === me.role;
    const row = el('div', 'row align-items-end' + (mine ? ' justify-content-end' : ''));
    const column = el('div', 'col-11 col-lg-9');
    const node = el('article', `chat-bubble ${mine ? 'chat-bubble-me' : ''}${fresh.has(m.id) ? ' fresh' : ''}`);
    node.dataset.m = m.id;
    const title = el('div', 'chat-bubble-title');
    const meta = el('div', 'row');
    meta.append(el('div', 'col chat-bubble-author', `${o.parties[m.role].name || t(m.role)} · ${t(m.role)}`));
    if (m.at) meta.append(el('time', 'col-auto chat-bubble-date', new Intl.DateTimeFormat(locale(), { timeStyle:'short' }).format(new Date(m.at))));
    title.append(meta);
    const body = el('div', 'chat-bubble-body');
    const text = m.translations?.[lang] || m.original;
    const translated = el('p', 'mb-0', text); translated.lang = m.translations?.[lang] ? lang : '';
    body.append(translated);
    if (m.original !== text) { const original = el('details', 'mt-2'); original.append(el('summary', '', t('original')), el('p', 'mb-0', m.original)); body.append(original); }
    if (mine && m.clarification) body.append(el('p', 'mt-2 mb-0 fw-semibold', m.clarification));
    const fields = Object.entries(m.proposal || {});
    if (fields.length) {
      const proposal = el('div', 'mt-3');
      const values = el('dl', 'row mb-2');
      for (const [key, value] of fields) values.append(el('dt', 'col-6', t(key)), el('dd', 'col-6', show(key, value) ?? ''));
      proposal.append(el('div', 'subheader mb-2', t('proposes')), values);
      if (m.appliedVersion) proposal.append(el('span', 'badge bg-success-lt text-success-emphasis', t('applied', { v:m.appliedVersion })));
      else if (m.version !== o.version || !editable) proposal.append(el('p', 'text-secondary small mb-0', t('outdated')));
      else if (mine) proposal.append(button(t('apply'), () => update('apply', { version:o.version, messageId:m.id }), 'btn btn-sm btn-primary'));
      else proposal.append(el('p', 'text-secondary small mb-0', t('awaiting', { name:otherName })));
      body.append(proposal);
    }
    node.append(title, body); column.append(node); row.append(column); box.append(row);
  }
  if (fresh.size || !known) box.scrollTop = box.scrollHeight;
  if (fresh.size) enter(box.querySelectorAll('.chat-bubble.fresh'), { y:8, gap:.06, spring:SPRING });
}

function setPane(pane) {
  const was = $('deal').dataset.pane;
  $('deal').dataset.pane = pane;
  $('pane-deal').hidden = pane !== 'deal';
  $('pane-talk').hidden = pane !== 'talk';
  for (const control of document.querySelectorAll('#deal .tabs button')) {
    const selected = control.dataset.pane === pane;
    control.setAttribute('aria-selected', String(selected));
    control.classList.toggle('active', selected);
  }
  if (moving && was !== pane) {
    const panel = $(pane === 'deal' ? 'pane-deal' : 'pane-talk');
    M.animate(panel, { opacity:[0, 1], y:[8, 0] }, SOFT);
  }
}

async function update(action, data) {
  try {
    const order = await api(`orders/${active}/${action}`, data);
    showDeal(order);
    await refresh(false);
    return order;
  } catch (error) {
    if (error.status === 409) await refresh().catch(() => {});
    throw error;
  }
}
async function select(id, agreement = false) {
  const order = await api('orders/' + encodeURIComponent(id));
  if (active !== id) {
    active = id;
    last = null;
    editorKey = '';
    $('message').value = '';
  }
  history.replaceState(null, '', '/?order=' + encodeURIComponent(id));
  if (view !== 'app') setView('app');
  sales.showSection('deals', { preserveOrder:true });
  notice('');
  setPane(agreement ? 'deal' : 'talk');
  showDeal(order);
  await refresh(false);
}

// ---------- workspace chrome ----------
function renderChrome(d) {
  const sig = JSON.stringify([lang, active, d.ai, d.stripe, d.wa, d.billing, d.sellers, d.orders.map(o => [o.id, o.terms.product, o.version, o.status])]);
  if (sig === chromeSig) return; chromeSig = sig;
  $('profile-open').hidden = me.role !== 'seller';
  $('profile-open-label').textContent = profile.label;
  $('who').textContent = `${me.name || me.email} · ${t(me.role)}`;
  const cap = (on, yes, no) => { const li = el('li', on ? 'on' : 'off'); li.append(el('span', 'dot'), el('span', '', t(on ? yes : no))); return li; };
  $('caps').replaceChildren(cap(d.ai, 'aiOn', 'aiOff'), cap(d.stripe, 'stripeOn', 'stripeOff'));

  // The same real action in two places: beside Deloa on wide screens, under the deal on phones.
  for (const nd of [$('newdeal'), $('newdeal2')]) {
    nd.replaceChildren();
    if (me.role === 'buyer' && d.sellers.length) nd.append(button(t('newDeal', { name: d.sellers[0].name || t('seller') }), async () => { const o = await api('orders', { sellerId: d.sellers[0].id }); await select(o.id); }, 'btn btn-primary'));
  }

  const plan = $('plan'); plan.hidden = !d.billing; plan.replaceChildren();
  if (d.billing) {
    const b = d.billing, info = el('div');
    const state = b.status === 'active' ? t('planActive') : b.status === 'canceled' ? t('planCanceled') : '';
    const head = el('div', 'd-flex flex-wrap align-items-center gap-2 mb-2'); head.append(el('h3', 'h2 mb-0', t('planTitle')), el('span', 'fw-semibold', t('planPrice', { amount: money(d.plan.amount) })));
    if (state) head.append(el('span', 'badge ' + (b.status === 'active' ? 'bg-success-lt text-success-emphasis' : 'bg-secondary-lt'), state));
    info.append(head, el('p', 'text-secondary', t('planNote') + (d.requireSubscription && b.status !== 'active' ? ' ' + t('planRequired') : '')));
    if (b.subscriptionId) info.append(el('p', 'text-secondary small dash-break', b.subscriptionId));
    const acts = el('div', 'btn-list');
    const go = async () => { const r = await api('billing/checkout', {}); if (r.billing.url) location.assign(r.billing.url); };
    const set = async action => { await api('billing/' + action, {}); chromeSig = ''; await refresh(false); };
    if (b.status === 'none' || b.status === 'canceled') acts.append(button(t('subscribe'), go, 'btn btn-primary'));
    if (b.status === 'checkout_creating' || b.status === 'checkout_open') acts.append(button(t('planResume'), go, 'btn btn-primary'));
    if (b.status === 'checkout_open') acts.append(button(t('planCheck'), () => set('reconcile')), button(t('planCancel'), () => set('expire')));
    plan.append(info, acts);
  }

  const wa = $('wa'); wa.replaceChildren();
  if (d.wa) wa.append(button(t('waLink'), async () => { const r = await api('pair', {}); notice(t('waCode', { code: r.code })); }));

  $('orders').hidden = !d.orders.length; $('orders').setAttribute('aria-label', t('dealsNav'));
  $('orders').replaceChildren(...d.orders.map(o => {
    const b = button('', () => select(o.id, true), 'list-group-item list-group-item-action' + (active === o.id ? ' active' : ''));
    const title = el('span', 'd-block w-100 text-truncate fw-semibold', o.terms.product || t('untitled'));
    const meta = el('span', 'd-block w-100 small', `v${o.version} · ${t('s_' + o.status)}`);
    b.classList.add('d-block');
    b.append(title, meta);
    if (active === o.id) b.setAttribute('aria-current', 'true');
    return b;
  }));
  companion();
}

async function refresh(load = true) {
  if (refreshing) return; refreshing = true;
  try {
    const d = await api('me');
    if (view === 'profile') return; // A poll started before the profile editor opened.
    const langChanged = !me || lang !== d.user.language;
    me = d.user; caps = d; lang = me.language;
    if (langChanged) { applyStatic(); editorKey = ''; }
    if (view !== 'app') { setView('app'); notice(''); }
    const explicitOrder = new URLSearchParams(location.search).get('order');
    if (load) {
      const id = active || explicitOrder || d.orders[0]?.id;
      const o = d.orders.find(x => x.id === id);
      if (o) {
        if (!last && explicitOrder) setPane('deal');
        active = id;
        if (!last || last.id !== o.id || last.revision !== o.revision || langChanged) showDeal(o);
      }
      else {
        $('deal').hidden = true;
        active = null;
        last = null;
        if (explicitOrder) $('dashboard-feedback').textContent = 'This Living Deal is unavailable for this account.';
      }
    }
    setPane($('deal').dataset.pane);
    renderChrome(d);
    sales.renderAccount(d, active);
    if (!returnHandled) { returnHandled = true; await handleReturn(d); }
  } finally { refreshing = false; }
}

// Returning from Stripe proves nothing by itself: ask the server to verify with Stripe.
async function handleReturn(d) {
  const q = new URLSearchParams(location.search);
  if (q.get('checkout') === 'return' && last?.checkout?.id && LOCKED.includes(last.status)) {
    history.replaceState(null, '', '/?order=' + encodeURIComponent(active)); setPane('deal');
    try { showDeal(await api(`orders/${active}/reconcile`, {})); } catch (e) { notice(e.message, 'error'); }
  } else if (q.get('billing') === 'return' && d.billing?.status === 'checkout_open') {
    history.replaceState(null, '', '/');
    try { await api('billing/reconcile', {}); chromeSig = ''; refreshing = false; await refresh(false); } catch (e) { notice(e.message, 'error'); }
  }
}

// ---------- voice ----------
function setRecordLabel() { const b = $('record'); b.textContent = t(recorder ? 'stop' : 'record'); b.classList.toggle('recording', !!recorder); b.setAttribute('aria-pressed', String(!!recorder)); companion(); }
function transcribe(blob, orderId = active) {
  if (!orderId || orderId !== active) return;
  return run(async () => {
    flight = t('transcribing'); companion();
    const r = await api(`orders/${orderId}/voice`, blob, blob.type || 'application/octet-stream');
    if (orderId === active) {
      $('message').value = r.text;
      $('message').focus();
      notice(t('transcribed'));
    }
  });
}
async function recordAudio(onStop) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio:true });
  const closeStream = () => stream.getTracks().forEach(track => track.stop());
  try {
    const mime = ['audio/webm', 'audio/mp4', 'audio/ogg'].find(type => MediaRecorder.isTypeSupported(type));
    const rec = new MediaRecorder(stream, mime ? { mimeType:mime } : {}), chunks = [];
    rec.ondataavailable = event => chunks.push(event.data);
    rec.onstop = () => {
      closeStream();
      onStop(new Blob(chunks, { type:rec.mimeType }));
    };
    rec.start();
    return rec;
  } catch (error) { closeStream(); throw error; }
}
let micPending = false;
$('record').onclick = async () => {
  if (recorder?.state === 'recording') { recorder.stop(); return; }
  if (recorder || micPending) return;
  micPending = true;
  const orderId = active;
  try {
    recorder = await recordAudio(blob => { recorder = null; setRecordLabel(); transcribe(blob, orderId); });
    setRecordLabel();
  } catch { notice(t('micDenied'), 'error'); } finally { micPending = false; }
};
$('audio').onchange = () => { const file = $('audio').files[0]; $('audio').value = ''; if (file) transcribe(file); };

// ---------- wiring ----------
$('authform').onsubmit = event => {
  event.preventDefault();
  run(async () => {
    const fields = Object.fromEntries(new FormData(event.target));
    const credentials = { email: fields.email.trim(), password: fields.password };
    await api(loginMode ? 'login' : 'signup', loginMode ? credentials : { ...fields, ...credentials });
    $('auth-password').value = '';
    setPasswordVisibility(false);
    me = null;
    await refresh();
    if (authSource === 'buyer') {
      try { await sales.claimAfterAuth(me); }
      catch (error) {
        setView('public-enquiry');
        await sales.loadPublic(me);
        if (me?.role === 'buyer') $('public-feedback').textContent = error.message + ' Try opening the Living Deal again.';
      }
      return;
    }
    if (!loginMode && me?.role === 'seller' && profile.attach(me.id)) {
      setView('profile');
      await profile.attachedReview();
    }
  });
};
function setPasswordVisibility(visible) {
  const input = $('auth-password');
  const toggle = $('auth-password-visibility');
  input.type = visible ? 'text' : 'password';
  toggle.setAttribute('aria-label', t(visible ? 'authHidePassword' : 'authShowPassword'));
  toggle.querySelector('.show-password-icon').hidden = visible;
  toggle.querySelector('.hide-password-icon').hidden = !visible;
}
$('auth-password-visibility').onpointerdown = event => {
  if (document.activeElement === $('auth-password')) event.preventDefault();
};
$('auth-password-visibility').onclick = () => setPasswordVisibility($('auth-password').type === 'password');

const authScrollport = $('auth').closest('.scrollport');
const visualViewport = window.visualViewport;
const touchScreen = matchMedia('(pointer: coarse)');
function syncAuthViewport() {
  if (view !== 'auth' || !visualViewport || !touchScreen.matches) return;
  const glass = authScrollport.parentElement;
  const resize = visualViewport.scale === 1 && glass.clientHeight - visualViewport.height > 80;
  const top = resize ? Math.max(0, visualViewport.offsetTop - glass.getBoundingClientRect().top) : 0;
  const bottom = resize ? Math.max(0, glass.clientHeight - top - visualViewport.height) : 0;
  authScrollport.style.setProperty('--auth-keyboard-top', top + 'px');
  authScrollport.style.setProperty('--auth-keyboard-bottom', bottom + 'px');
  const focused = document.activeElement;
  if (!resize || !(focused instanceof HTMLInputElement) || !authScrollport.contains(focused)) return;
  const field = focused.getBoundingClientRect(), port = authScrollport.getBoundingClientRect();
  if (field.top < port.top + 12 || field.bottom > port.bottom - 12) {
    focused.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}
visualViewport?.addEventListener('resize', syncAuthViewport);
visualViewport?.addEventListener('scroll', syncAuthViewport);

function openAuth(login, source = 'marketing', identity = null) {
  loginMode = login;
  authSource = source;
  buyerIdentity = identity;
  notice('');
  const form = $('authform');
  $('auth-publish-note').hidden = login || source !== 'onboarding';
  $('auth-password-hint').hidden = login;
  form.elements.role.value = source === 'buyer' ? 'buyer' : 'seller';
  form.elements.password.autocomplete = login ? 'current-password' : 'new-password';
  form.elements.password.minLength = login ? 0 : 10;
  form.elements.password.value = '';
  if (login) form.elements.password.removeAttribute('aria-describedby');
  else form.elements.password.setAttribute('aria-describedby', 'auth-password-hint');
  setPasswordVisibility(false);
  if (identity) {
    form.elements.name.value = identity.name;
    if (identity.email) form.elements.email.value = identity.email;
    lang = identity.language;
  }
  setView('auth');
  applyStatic();
  $('authheading').focus({ preventScroll: true });
}

function openBusinessProfile() {
  if (me?.role !== 'seller') return;
  setView('profile');
  profile.start(me.id, me.name, caps.profile);
}
const profile = window.createDeloaProfile(() => lang, name => {
  $('authform').elements.name.value = name;
  openAuth(false, 'onboarding');
}, () => {
  setView('app');
  sales.renderAccount(caps, active);
  companion();
}, saveBusinessProfile);

const sales = window.createDeloaSales({
  $, el, api, t, locale, openOrder:select, openProfile:openBusinessProfile,
  openBuyerAuth:(login, identity) => openAuth(login, 'buyer', identity),
  report:message => notice(message, 'error'),
  recordAudio,
  async sendMessage(id, text) {
    const order = await api('orders/' + encodeURIComponent(id) + '/message', { text });
    if (active === id) showDeal(order);
    await refresh(false);
    return order;
  }
});

function confirmProfilePublication() {
  const dialog = $('profile-publication');
  dialog.returnValue = '';
  return new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'publish'), { once: true });
    dialog.showModal();
  });
}

async function saveBusinessProfile(draft, disclosed) {
  if (!Object.hasOwn(caps, 'profile')) return; // Local drafts still work on the stable backend.
  const previous = caps.profile;
  const savedProducts = previous?.products.join(', ') || previous?.description || '';
  const savedLocation = previous ? [previous.city, previous.region, previous.country].filter(Boolean).join(', ') : '';
  if (previous?.businessName === draft.business && savedProducts === draft.products && savedLocation === draft.origin) return;

  if (!disclosed && !await confirmProfilePublication()) return false;

  const location = draft.origin.split(',').map(part => part.trim()).filter(Boolean);
  const [city = '', region = '', country = ''] = location.length === 2
    ? [location[0], '', location[1]]
    : location.length <= 3 ? location : [draft.origin];
  const products = draft.products === savedProducts && previous
    ? previous.products
    : draft.products ? [draft.products.slice(0, 80)] : [];
  const response = await api('profile', {
    ...previous,
    businessName: draft.business,
    city: draft.origin === savedLocation ? previous?.city : city,
    region: draft.origin === savedLocation ? previous?.region : region,
    country: draft.origin === savedLocation ? previous?.country : country,
    products,
    description: previous?.description || (draft.products.length > 80 ? draft.products : ''),
    languages: previous?.languages?.length ? previous.languages : [lang]
  });
  caps.profile = response.profile;
  caps.enquiryLink = response.enquiryLink;
}
$('profile-open').onclick = openBusinessProfile;
$('scene-language').onchange = event => { lang = event.target.value; applyStatic(); profile.welcome(); };
$('navsignin').onclick = () => openAuth(true, 'welcome');
$('market-signin').onclick = () => openAuth(true);
$('public-back').onclick = () => location.assign('/');
for (const start of document.querySelectorAll('[data-onboard]')) start.onclick = () => {
  setView('landing');
  $('scene-title').focus({ preventScroll:true });
};
$('toggle').onclick = () => {
  if (busy) return;
  if (authSource === 'buyer') openAuth(!loginMode, 'buyer', buyerIdentity);
  else if (loginMode) setView('landing');
  else openAuth(true, authSource);
};
$('auth-back').onclick = () => {
  if (busy) return;
  if (authSource === 'buyer') { setView('public-enquiry'); return; }
  if (authSource === 'onboarding') { setView('landing'); profile.start(); return; }
  if (authSource === 'welcome') setView('landing');
  else location.assign('/marketing.html');
};
$('logout').onclick = () => run(async () => { await api('logout', {}); location.assign('/'); });
$('composer').onsubmit = e => {
  e.preventDefault();
  run(async () => {
    flight = t('sending'); companion(); // "working" is shown only while the real AI request is in flight
    await update('message', { text: $('message').value }); $('message').value = '';
  });
};
for (const b of document.querySelectorAll('.tabs button')) b.onclick = () => setPane(b.dataset.pane);

const faceArt = $('agent-face-art');
for (const face of document.querySelectorAll('.agent-face')) face.append(faceArt.content.cloneNode(true));
setView('loading'); applyStatic(); setPane('talk');
async function boot() {
  const query = new URLSearchParams(location.search);
  if (sales.slug) {
    setView('public-enquiry');
    const session = await api('me').catch(() => null);
    await sales.loadPublic(session?.user);
    return;
  }
  try { await refresh(); }
  catch (error) {
    if (['order', 'billing', 'signin', 'workspace'].some(key => query.has(key))) {
      openAuth(true);
    } else if (query.has('welcome')) {
      setView('landing');
    } else if (error.status === 401) {
      location.replace('/marketing.html' + location.search + location.hash);
    } else {
      setView('marketing');
      $('connection-error').hidden = false;
    }
  }
}
void boot();
setInterval(() => { if (me && view === 'app' && !busy) refresh().catch(() => {}); }, 2500);
