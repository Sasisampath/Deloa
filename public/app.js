// Deloa — The Living Deal. Every visual state below, including the character, is rendered from server data;
// animations run only when a newer server revision differs from the one already on screen.
const $ = id => document.getElementById(id);
const I = window.FO_I18N;
const BUYER_FIELDS = ['product', 'quantity', 'customization', 'destination'];
const SELLER_FIELDS = ['unitMinor', 'shippingMinor', 'depositPct', 'leadDays'];
const LOCKED = ['checkout_creating', 'checkout_open'];

let lang = ['fr', 'ta'].find(l => (navigator.language || '').startsWith(l)) || 'en';
let me = null, caps = null, active = null, last = null, loginMode = false, busy = false, refreshing = false;
let chromeSig = '', editorKey = '', recorder = null, returnHandled = false;
// Character inputs. Each one is set only by a real event: an in-flight request, a failed request, a server revision.
let view = 'loading', flight = '', problem = '', info = '', voided = null;
const ART = ['idle', 'listening', 'working', 'reviewing', 'agreed', 'attention'];
const seen = new Map(); // order id -> Set of message ids already shown

const t = (key, vars = {}) => (I[lang][key] ?? I.en[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const locale = () => ({ fr: 'fr-FR', ta: 'ta-IN', en: 'en-IE' })[lang];
const money = n => new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR' }).format(n / 100);
const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text !== undefined) x.textContent = text; return x; };

// ---------- motion (Motion for JavaScript, vendored in /vendor/motion.js; MIT) ----------
// One engine, shared tokens. Everything stays visible if Motion is missing or the visitor prefers reduced motion.
const M = window.Motion, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, moving = !!M && !calm;
const SPRING = { type: 'spring', stiffness: 320, damping: 26 }, SOFT = { type: 'spring', stiffness: 150, damping: 20 };
if (moving) document.documentElement.classList.add('motion');
// Blur-fade entrance with a stagger (pattern adapted from Magic UI "blur fade" / "animated list", MIT).
function enter(nodes, { y = 16, gap = 0.07, delay = 0, spring = SOFT } = {}) {
  nodes = [...nodes].filter(n => n && !n.hidden); if (!moving || !nodes.length) return;
  M.animate(nodes, { opacity: [0, 1], y: [y, 0], filter: ['blur(6px)', 'blur(0px)'] }, { ...spring, delay: M.stagger(gap, { startDelay: delay }) });
}
// Number ticker (pattern adapted from Magic UI "number ticker", MIT): the final text is set first, the count is decoration.
function tick(node, from, to, fmt) {
  node.textContent = fmt(to); if (!moving || from === to || !Number.isFinite(from)) return;
  M.animate(from, to, { duration: 0.7, ease: [0.2, 0.75, 0.25, 1], onUpdate: v => { node.textContent = fmt(Math.round(v)); }, onComplete: () => { node.textContent = fmt(to); } });
}
// A value that the server just wrote into the agreement travels from its proposal chip to its row.
function transfer(from, to) {
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(); if (!moving || !a.width || !b.width) return;
  const ghost = el('span', 'fly', from.textContent); document.body.append(ghost);
  ghost.style.left = a.left + 'px'; ghost.style.top = a.top + 'px';
  M.animate(ghost, { x: [0, b.right - a.left - a.width], y: [0, b.top - a.top], opacity: [1, 1, 0], scale: [1, 0.9] }, { ...SOFT }).finished.then(() => ghost.remove(), () => ghost.remove());
}
// Verified-payment celebration: brand-coloured confetti from the character. Called only on an observed transition into "paid".
function confetti(origin) {
  const r = origin.getBoundingClientRect(); if (!moving || !r.width) return;
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2, colors = ['#533AFD', '#8171FF', '#A99BFF', '#E3DEFF', '#16A34A'];
  for (let i = 0; i < 40; i++) {
    const c = el('i', 'confetti' + (i % 3 ? '' : ' round')); c.style.left = cx + 'px'; c.style.top = cy + 'px'; c.style.background = colors[i % colors.length]; document.body.append(c);
    const a = Math.random() * Math.PI * 2, d = 110 + Math.random() * 240, x = Math.cos(a) * d, y = Math.sin(a) * d;
    M.animate(c, { x: [0, x], y: [0, y - 90, y + 180], rotate: [0, (Math.random() - 0.5) * 720], opacity: [1, 1, 0] }, { duration: 1.5 + Math.random() * 0.7, ease: [0.15, 0.8, 0.3, 1] }).finished.then(() => c.remove(), () => c.remove());
  }
}
function button(text, fn, cls = '') { const b = el('button', cls, text); b.type = 'button'; b.onclick = () => run(fn); return b; }
function notice(text, kind = 'info') { problem = kind === 'error' ? text || '' : ''; info = kind === 'error' ? '' : text || ''; $('autherror').textContent = view === 'app' ? '' : problem; companion(); }
function setView(v) {
  view = v; document.body.dataset.view = v;
  for (const id of ['landing', 'auth', 'workspace']) $(id).hidden = id !== (v === 'app' ? 'workspace' : v);
  for (const n of document.querySelectorAll('[data-show]')) n.hidden = !n.dataset.show.split(' ').includes(v);
  if (v !== 'app') window.scrollTo(0, 0);
  if (v === 'landing') landingIntro();
  if (v === 'auth') enter([$('authmascot'), $('authheading'), $('authlead'), $('authform')], { y: 18, gap: 0.08 });
}

// ---------- the character ----------
function mountMascots() {
  for (const m of document.querySelectorAll('.mascot')) {
    const stage = el('span', 'stage');
    for (const s of m.dataset.only ? [m.dataset.only] : ART) {
      const img = new Image(); img.alt = ''; img.decoding = 'async'; img.dataset.s = s;
      img.src = `/mascot/deloa-${s}${m.dataset.hero ? '-hero' : ''}.png`; stage.append(img);
    }
    m.prepend(stage); m.dataset.state = m.dataset.only || 'idle'; m.setAttribute('aria-hidden', 'true');
    stage.addEventListener('animationend', () => m.classList.remove('pop', 'celebrate'));
  }
}
// One short motion for a transition that was actually observed (never on first load of an existing state).
function accent(kind) { const m = $('mascot'); m.classList.remove('pop', 'celebrate'); void m.offsetWidth; m.classList.add(kind); }
function companion() {
  if (view !== 'app' || !me) return;
  const o = last, role = me.role, has = !!(caps && caps.orders.length);
  let state = 'idle', text = '';
  if (recorder) { state = 'listening'; text = t('m_listening'); }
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
  m.classList.toggle('paid', paid); $('verified').hidden = !paid; $('verified').textContent = '✓ ' + t('verified');
  const line = $('notice'); if (line.textContent !== text) line.textContent = text;
  line.className = 'line' + (state === 'attention' ? ' error' : paid ? ' ok' : '');
  const box = $('companion'); box.classList.toggle('big', !has); box.dataset.state = state;
  $('hello').hidden = has; if (!has) $('hello').textContent = me.name ? t('hello', { name: me.name }) : t('helloAnon');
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
  $('authheading').textContent = t(loginMode ? 'signin' : 'signup');
  $('authlead').textContent = t(loginMode ? 'authLeadIn' : 'authLeadUp');
  $('toggle').textContent = t(loginMode ? 'toSignup' : 'toSignin');
  for (const n of document.querySelectorAll('[data-money]')) n.textContent = money(+n.dataset.money);
  for (const n of document.querySelectorAll('[data-units]')) n.textContent = t('units', { n: new Intl.NumberFormat(locale()).format(+n.dataset.units) });
  for (const b of document.querySelectorAll('.pill[data-lang]')) b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
  $('langpick').value = lang; $('authform').elements.language.value = lang;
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
  $('version').textContent = t('version', { v: o.version });
  $('quoteno').textContent = q ? t('quoteNo', { n: q.number }) : '';
  $('tabstate').textContent = t('s_' + o.status);
  $('pane-deal').dataset.status = o.status;

  // Progress rail: each step reflects stored order data.
  const done = [!!(tm.product && tm.quantity && tm.destination), !!(q && q.complete), ['approved', ...LOCKED, 'paid'].includes(o.status), o.status === 'paid'];
  const now = done.indexOf(false);
  $('rail').replaceChildren(...done.map((d, i) => {
    const li = el('li', d ? 'done' : i === now ? 'now' : '');
    li.append(el('span', 'dot', d ? '✓' : String(i + 1)), el('span', 'steplabel', t('step' + (i + 1))));
    if (i === now) li.setAttribute('aria-current', 'step');
    return li;
  }));

  // Terms: a changed value flashes once, only when the server confirmed a different value.
  $('terms').replaceChildren(...[...BUYER_FIELDS, ...SELLER_FIELDS].map(k => {
    const row = el('div', 'term' + (prior && prior.terms[k] !== tm[k] ? ' changed' : '')); row.dataset.k = k;
    const v = show(k, tm[k]);
    row.append(el('dt', '', t(k)), el('dd', v === null ? 'pending' : '', v ?? t('pending')));
    return row;
  }));

  const quote = $('quote'); quote.replaceChildren();
  quote.className = 'quote' + (q && prior && prior.quote?.total !== q.total ? ' changed' : '');
  if (q) {
    // A changed amount counts from the previous server value to the new one; an unchanged or first-seen amount is just shown.
    const line = (label, key, cls = '') => { const r = el('div', 'qline ' + cls), b = el('b', '', money(q[key])); r.append(el('span', '', label), b); if (prior && prior.quote && prior.quote[key] !== q[key]) tick(b, prior.quote[key], q[key], money); return r; };
    quote.append(
      line(`${t('goods')} · ${new Intl.NumberFormat(locale()).format(tm.quantity)} × ${money(tm.unitMinor)}`, 'goods'),
      line(t('shippingMinor'), 'shipping'),
      line(t('total'), 'total', 'sum'),
      line(`${t(o.status === 'paid' ? 'depositPct' : 'depositDue')} · ${tm.depositPct}\u00a0%`, 'deposit', 'due'),
      line(t('balance'), 'balance'));
  }

  // Approvals: two seals that merge into one when both parties approved this exact version.
  const agreed = agreedNow(o), wasAgreed = prior ? agreedNow(prior) : agreed;
  const seals = $('seals');
  seals.className = 'seals' + (agreed ? ' merged' : '') + (agreed && !wasAgreed ? ' merging' : '') + (!agreed && wasAgreed ? ' split' : '');
  seals.replaceChildren(...['buyer', 'seller'].map(r => {
    const yes = o.approvals[r] === o.version;
    const s = el('span', 'seal' + (yes ? ' yes' : ''));
    const who = el('span', 'sealtext'); who.append(el('b', '', o.parties[r].name || t(r)), el('small', '', `${t(r)} · ${t(yes ? 'approved' : 'notYet')}`));
    s.append(el('span', 'mark ' + r, yes ? '✓' : ''), who);
    return s;
  }), el('span', 'agreed', t('agreed', { v: o.version })));
  const reset = !!prior && prior.version !== o.version && !!(prior.approvals.buyer || prior.approvals.seller);
  $('resetnote').hidden = !reset; $('resetnote').textContent = reset ? t('resetNote') : '';
  if (reset) voided = o.revision;

  // Status line and receipt.
  const status = $('status'); status.replaceChildren();
  if (o.status === 'paid') {
    const stamp = el('div', 'stamp' + (prior && prior.status !== 'paid' ? ' landing' : ''));
    const head = el('strong'); head.append(el('span', 'tick', '✓'), document.createTextNode(t('paid')));
    const amount = el('span', 'amount', money(o.payment.amount)); if (prior && prior.status !== 'paid') tick(amount, 0, o.payment.amount, money);
    stamp.append(head, amount, el('span', '', t('paidBy', { amount: money(o.payment.amount) })), el('span', 'mono small', t('ref', { id: o.payment.sessionId })));
    status.append(stamp);
  } else if (LOCKED.includes(o.status)) status.append(el('p', 'note', t(role === 'buyer' ? (o.status === 'checkout_creating' ? 'creating' : 'locked') : 'buyerPaying')));
  else if (o.status === 'approved' && o.lastFailure?.version === o.version) status.append(el('p', 'note warn', t('failed')));
  else if (o.status === 'draft' && !(q && q.complete)) status.append(el('p', 'note', t('incomplete')));
  else if (o.status === 'draft' && o.approvals[role] === o.version) status.append(el('p', 'note', `${t('youApproved', { v: o.version })} ${t('waitingOther', { name: otherName })}`));

  const actions = $('actions'); actions.replaceChildren();
  if (editable && q && q.complete && o.approvals[role] !== o.version) actions.append(button(t('approve', { v: o.version }), () => update('approve', { version: o.version }), 'primary'));
  if (role === 'buyer' && (o.status === 'approved' || LOCKED.includes(o.status))) {
    actions.append(button(o.status === 'approved' ? t('pay', { amount: money(q.deposit) }) : t('resume'), async () => { const v = await update('checkout', {}); if (v.checkout?.url) location.assign(v.checkout.url); }, 'primary pay' + (agreed && !wasAgreed ? ' emerging' : '')));
  }
  if (o.checkout?.id && LOCKED.includes(o.status)) {
    actions.append(button(t('refresh'), () => update('reconcile', {}), 'quiet'));
    if (role === 'buyer') actions.append(button(t('close'), () => update('expire', {}), 'quiet'));
  }
  if (q) { const p = el('button', 'quiet', t('print')); p.type = 'button'; p.onclick = () => window.print(); actions.append(p); }

  renderEditor(o, editable);
  renderMessages(o, editable, otherName);
  $('composer').hidden = !editable;
  $('lockednote').hidden = editable; $('lockednote').textContent = editable ? '' : t(o.status === 'paid' ? 'paid' : 'locked');

  // On a phone, bring the agreement forward when the server changed its version or status.
  if (prior && (prior.version !== o.version || prior.status !== o.status)) setPane('deal');
  companion();
  // Character accents fire only on a transition this page watched the server make.
  if (prior && prior.version !== o.version) requestAnimationFrame(() => {
    const src = [...o.messages].reverse().find(m => m.appliedVersion === o.version); if (!src) return;
    for (const row of document.querySelectorAll('#terms .term.changed')) {
      const chip = document.querySelector(`#messages [data-m="${src.id}"] [data-k="${row.dataset.k}"] b`); if (chip) transfer(chip, row.lastChild);
    }
  });
  if (prior && prior.status !== 'paid' && o.status === 'paid') { accent('celebrate'); confetti($('mascot')); }
  else if (prior && !wasAgreed && agreed) accent('pop');
  if (moving && prior && agreed && !wasAgreed) { // the two approval seals spring together, once, when the second approval is observed
    const [a, b, label] = seals.children, bounce = { type: 'spring', stiffness: 260, damping: 11 };
    M.animate(a, { x: [-56, 0], rotate: [-18, 0] }, bounce); M.animate(b, { x: [56, 0], rotate: [18, 0] }, bounce);
    M.animate(label, { opacity: [0, 1], x: [16, 0] }, { ...SOFT, delay: 0.45 });
  }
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
  const field = (name, label, value, attrs = {}) => { const l = el('label'); const i = el('input'); i.name = name; i.value = value ?? ''; Object.assign(i, attrs); l.append(el('span', '', label), i); return l; };
  const grid = el('div', 'formgrid');
  if (isBuyer) {
    const dest = el('label'); const sel = el('select'); sel.name = 'destination';
    for (const [v, text] of [['', '—'], ['France', 'France']]) { const op = el('option', '', text); op.value = v; sel.append(op); }
    sel.value = tm.destination || ''; dest.append(el('span', '', t('destination')), sel);
    grid.append(field('product', t('product'), tm.product, { maxLength: 300 }), field('quantity', t('quantity'), tm.quantity, { type: 'number', min: '1', max: '100000', step: '1', inputMode: 'numeric' }), field('customization', t('customization'), tm.customization, { maxLength: 300 }), dest);
  } else {
    grid.append(field('unitMinor', t('unitEur'), euroInput(tm.unitMinor), { inputMode: 'decimal', placeholder: '2.50' }), field('shippingMinor', t('shipEur'), euroInput(tm.shippingMinor), { inputMode: 'decimal', placeholder: '50.00' }), field('depositPct', t('depositField'), tm.depositPct, { type: 'number', min: '1', max: '100', step: '1', inputMode: 'numeric' }), field('leadDays', t('leadField'), tm.leadDays, { type: 'number', min: '1', max: '365', step: '1', inputMode: 'numeric' }));
  }
  const save = el('button', '', t('save')); save.type = 'submit';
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
      await update('terms', { version: last.version, patch });
    });
  };
}

function renderMessages(o, editable, otherName) {
  const box = $('messages'), known = seen.get(o.id), fresh = new Set();
  if (known) for (const m of o.messages) if (!known.has(m.id)) fresh.add(m.id);
  seen.set(o.id, new Set(o.messages.map(m => m.id)));
  box.replaceChildren();
  if (!o.messages.length) box.append(el('p', 'threadempty', t('talkEmpty')));
  for (const m of o.messages) {
    const mine = m.role === me.role;
    const node = el('article', `msg ${mine ? 'mine' : 'theirs'}${fresh.has(m.id) ? ' fresh' : ''}`); node.dataset.m = m.id;
    const text = m.translations?.[lang] || m.original;
    node.append(el('p', 'who', `${o.parties[m.role].name || t(m.role)} · ${t(m.role)}`), el('p', 'text', text));
    node.lastChild.lang = m.translations?.[lang] ? lang : '';
    if (m.original !== text) { const d = el('details', 'orig'); d.append(el('summary', '', t('original')), el('p', '', m.original)); node.append(d); }
    const fields = Object.entries(m.proposal || {});
    if (fields.length) {
      const p = el('div', 'proposal'); const chips = el('ul', 'chips');
      for (const [k, v] of fields) { const li = el('li'); li.dataset.k = k; li.append(el('span', '', t(k)), el('b', '', show(k, v) ?? '')); chips.append(li); }
      p.append(el('p', 'label', t('proposes')), chips);
      if (m.appliedVersion) p.append(el('p', 'pstate ok', t('applied', { v: m.appliedVersion })));
      else if (m.version !== o.version || !editable) p.append(el('p', 'pstate', t('outdated')));
      else if (mine) p.append(button(t('apply'), () => update('apply', { version: o.version, messageId: m.id }), 'primary'));
      else p.append(el('p', 'pstate', t('awaiting', { name: otherName })));
      node.append(p);
    }
    box.append(node);
  }
  if (fresh.size || !known) box.scrollTop = box.scrollHeight;
  if (fresh.size) enter(box.querySelectorAll('.msg.fresh'), { y: 18, gap: 0.09, spring: SPRING }); // a message that just arrived springs in
}

function setPane(pane) {
  const was = $('deal').dataset.pane; $('deal').dataset.pane = pane;
  if (moving && was !== pane && matchMedia('(max-width: 900px)').matches) M.animate($(pane === 'deal' ? 'pane-deal' : 'pane-talk'), { opacity: [0, 1], x: [pane === 'deal' ? 28 : -28, 0] }, SPRING);
  for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', String(b.dataset.pane === pane));
}

async function update(action, data) {
  const o = await api(`orders/${active}/${action}`, data);
  showDeal(o); await refresh(false); return o;
}
async function select(id) {
  active = id; last = null; editorKey = '';
  history.replaceState(null, '', '/?order=' + encodeURIComponent(id));
  setPane('talk'); showDeal(await api('orders/' + id)); await refresh(false);
}

// ---------- workspace chrome ----------
function renderChrome(d) {
  const sig = JSON.stringify([lang, active, d.ai, d.stripe, d.wa, d.billing, d.sellers, d.orders.map(o => [o.id, o.terms.product, o.version, o.status])]);
  if (sig === chromeSig) return; chromeSig = sig;
  $('who').textContent = `${me.name || me.email} · ${t(me.role)}`;
  const cap = (on, yes, no) => { const li = el('li', on ? 'on' : 'off'); li.append(el('span', 'dot'), el('span', '', t(on ? yes : no))); return li; };
  $('caps').replaceChildren(cap(d.ai, 'aiOn', 'aiOff'), cap(d.stripe, 'stripeOn', 'stripeOff'));

  // The same real action in two places: beside Deloa on wide screens, under the deal on phones.
  for (const nd of [$('newdeal'), $('newdeal2')]) {
    nd.replaceChildren();
    if (me.role === 'buyer' && d.sellers.length) nd.append(button(t('newDeal', { name: d.sellers[0].name || t('seller') }), async () => { const o = await api('orders', { sellerId: d.sellers[0].id }); await select(o.id); }, 'primary'));
  }

  const plan = $('plan'); plan.hidden = !d.billing; plan.replaceChildren();
  if (d.billing) {
    const b = d.billing, info = el('div');
    const state = b.status === 'active' ? t('planActive') : b.status === 'canceled' ? t('planCanceled') : '';
    const head = el('p', 'planhead'); head.append(el('b', '', t('planTitle')), el('span', 'planprice', t('planPrice', { amount: money(d.plan.amount) })));
    if (state) head.append(el('span', 'chip' + (b.status === 'active' ? ' ok' : ''), state));
    info.append(head, el('p', 'fine', t('planNote') + (d.requireSubscription && b.status !== 'active' ? ' ' + t('planRequired') : '')));
    if (b.subscriptionId) info.append(el('p', 'mono small', b.subscriptionId));
    const acts = el('div', 'actions');
    const go = async () => { const r = await api('billing/checkout', {}); if (r.billing.url) location.assign(r.billing.url); };
    const set = async action => { await api('billing/' + action, {}); chromeSig = ''; await refresh(false); };
    if (b.status === 'none' || b.status === 'canceled') acts.append(button(t('subscribe'), go));
    if (b.status === 'checkout_creating' || b.status === 'checkout_open') acts.append(button(t('planResume'), go, 'primary'));
    if (b.status === 'checkout_open') acts.append(button(t('planCheck'), () => set('reconcile'), 'quiet'), button(t('planCancel'), () => set('expire'), 'quiet'));
    plan.append(info, acts);
  }

  const wa = $('wa'); wa.replaceChildren();
  if (d.wa) wa.append(button(t('waLink'), async () => { const r = await api('pair', {}); notice(t('waCode', { code: r.code })); }, 'quiet'));

  $('orders').hidden = d.orders.length < 2; $('orders').setAttribute('aria-label', t('dealsNav'));
  $('orders').replaceChildren(...d.orders.map(o => {
    const b = button('', () => select(o.id), 'order' + (active === o.id ? ' selected' : ''));
    b.append(el('span', 'oname', o.terms.product || t('untitled')), el('span', 'ometa', `v${o.version} · ${t('s_' + o.status)}`));
    if (active === o.id) b.setAttribute('aria-current', 'true');
    return b;
  }));
  companion();
}

async function refresh(load = true) {
  if (refreshing) return; refreshing = true;
  try {
    const d = await api('me');
    const langChanged = !me || lang !== d.user.language;
    me = d.user; caps = d; lang = me.language;
    if (langChanged) { applyStatic(); editorKey = ''; }
    if (view !== 'app') { setView('app'); notice(''); }
    if (load) {
      const id = active || new URLSearchParams(location.search).get('order') || d.orders[0]?.id;
      const o = d.orders.find(x => x.id === id);
      if (o) { active = id; if (!last || last.id !== o.id || last.revision !== o.revision || langChanged) showDeal(o); }
      else { $('deal').hidden = true; active = null; last = null; }
    }
    renderChrome(d);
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
function transcribe(blob) {
  return run(async () => {
    flight = t('transcribing'); companion();
    const r = await api(`orders/${active}/voice`, blob, blob.type || 'application/octet-stream');
    $('message').value = r.text; $('message').focus(); notice(t('transcribed'));
  });
}
let micPending = false;
$('record').onclick = async () => {
  if (recorder) return recorder.stop();
  if (micPending) return; // a second click while the permission prompt is open must not start a second recording
  micPending = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = ['audio/webm', 'audio/mp4', 'audio/ogg'].find(x => MediaRecorder.isTypeSupported(x));
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : {}), chunks = [];
    rec.ondataavailable = e => chunks.push(e.data);
    rec.onstop = () => { stream.getTracks().forEach(x => x.stop()); recorder = null; setRecordLabel(); transcribe(new Blob(chunks, { type: rec.mimeType })); };
    rec.start(); recorder = rec; setRecordLabel();
  } catch { notice(t('micDenied'), 'error'); } finally { micPending = false; }
};
$('audio').onchange = () => { const file = $('audio').files[0]; $('audio').value = ''; if (file) transcribe(file); };

// ---------- wiring ----------
$('authform').onsubmit = e => {
  e.preventDefault();
  run(async () => { await api(loginMode ? 'login' : 'signup', Object.fromEntries(new FormData(e.target))); me = null; await refresh(); });
};
for (const r of $('authform').elements.language) r.onchange = e => { lang = e.target.value; applyStatic(); };
$('langpick').onchange = e => { lang = e.target.value; applyStatic(); };
function openAuth(login) {
  loginMode = login; notice('');
  for (const n of document.querySelectorAll('[data-signup]')) n.hidden = loginMode;
  setView('auth'); applyStatic(); $('authform').elements[loginMode ? 'email' : 'name'].focus();
}
for (const id of ['navstart', 'herostart', 'bandstart']) $(id).onclick = () => openAuth(false);
$('navsignin').onclick = () => openAuth(true);
for (const b of document.querySelectorAll('[data-start]')) b.onclick = () => { $('authform').elements.role.value = b.dataset.start; openAuth(false); };
for (const b of document.querySelectorAll('.pill[data-lang]')) b.onclick = () => { lang = b.dataset.lang; applyStatic(); };

// ---------- landing page (illustrative data only; labelled as such on the page) ----------
let stepTimer = 0, introDone = false;
function setStep(i, user) {
  const steps = $('steps'); steps.dataset.step = i;
  steps.querySelectorAll('button.num').forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)));
  if (user) { clearInterval(stepTimer); stepTimer = 0; }
  const card = steps.children[i].querySelector('.stepcard');
  enter(card.querySelectorAll('.row, dl > div, .miniagreed, .rtitle, .fine'), { y: 10, gap: 0.08, spring: SPRING });
  const amount = card.querySelector('.ramount'); if (amount) tick(amount, 0, +amount.dataset.money, money);
}
for (const b of document.querySelectorAll('#steps button.num')) b.onclick = () => setStep(+b.dataset.go, true);
[...$('steps').children].forEach((li, i) => li.querySelector('.stepcard').addEventListener('pointerenter', () => { if ($('steps').dataset.step !== String(i)) setStep(i, true); }));
function landingIntro() {
  if (introDone) return; introDone = true; setStep(0);
  if (!moving) return;
  enter(document.querySelectorAll('.hero-copy > *'), { y: 22, gap: 0.08 });
  M.animate('.hero-mascot', { opacity: [0, 1], scale: [0.7, 1], y: [30, 0] }, { type: 'spring', stiffness: 120, damping: 12, delay: 0.15 });
  enter(document.querySelectorAll('.hero-art .bubble'), { y: 20, gap: 0.45, delay: 0.7, spring: SPRING });
  M.animate('.minisheet', { opacity: [0, 1], x: [36, 0], scale: [0.96, 1] }, { ...SOFT, delay: 1.5 });
  enter(document.querySelectorAll('.minisheet .miniproduct, .minisheet dl > div, .minisheet .miniagreed, .minisheet .miniready'), { y: 8, gap: 0.14, delay: 1.9, spring: SPRING });
  M.animate('.orbit', { rotate: [-12, -8, -12] }, { duration: 14, repeat: Infinity, ease: 'easeInOut' });
  for (const sec of document.querySelectorAll('[data-reveal]')) {
    const kids = sec.matches('.how') ? [sec.children[0], sec.children[1], ...sec.querySelectorAll('.steps > li')] : sec.matches('.meet') ? [sec.children[0], ...sec.querySelectorAll('.states > li')] : sec.matches('.band, .langbar') ? [sec] : sec.children;
    for (const k of kids) k.classList.add('await');
    M.inView(sec, () => { for (const k of kids) k.classList.remove('await'); enter(kids, { y: 28, gap: 0.1 }); }, { amount: 0.25 });
  }
  // The walkthrough advances by itself while it is on screen, until the visitor picks a step.
  M.inView($('steps'), () => { stepTimer = setInterval(() => setStep((+$('steps').dataset.step + 1) % 3), 3200); return () => { clearInterval(stepTimer); stepTimer = 0; }; }, { amount: 0.4 });
}
$('toggle').onclick = () => openAuth(!loginMode);
$('logout').onclick = () => run(async () => { await api('logout', {}); location.assign('/'); });
$('composer').onsubmit = e => {
  e.preventDefault();
  run(async () => {
    flight = t('sending'); companion(); // "working" is shown only while the real AI request is in flight
    await update('message', { text: $('message').value }); $('message').value = '';
  });
};
for (const b of document.querySelectorAll('.tabs button')) b.onclick = () => setPane(b.dataset.pane);

mountMascots(); setView('loading'); applyStatic(); setPane('talk');
// Signed out: show the landing page, unless the visitor arrived on a deal or Stripe return link and needs to sign in.
refresh().catch(() => { const q = new URLSearchParams(location.search); if (q.has('order') || q.has('billing')) openAuth(true); else setView('landing'); });
setInterval(() => { if (me && !busy) refresh().catch(() => {}); }, 2500);
