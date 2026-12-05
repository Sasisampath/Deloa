// Sales lifecycle views. The server owns enquiries, agreement terms and payments.
window.createDeloaSales = function createDeloaSales({ $, el, api, t, locale, openOrder, sendMessage, recordAudio, openBuyerAuth, openProfile, report }) {
  const slug = new URLSearchParams(location.search).get('seller');
  const claimKey = 'deloa.enquiry.claim.' + slug;
  let claim, publicSeller, publicUser, account, data, inbox, metrics, dataKey = '';
  let loadingSales = false, lastFetch = 0, sending = false;
  let inboxError = '', metricsError = '', enquiryId = '', chatKey = '', chatSelected = '';
  let recording = null, askingForMic = false, transcribing = false;

  function claimFromTab() {
    try { return JSON.parse(sessionStorage.getItem(claimKey)); } catch { return null; }
  }
  function setClaim(value) {
    claim = value;
    try {
      if (value) sessionStorage.setItem(claimKey, JSON.stringify(value));
      else sessionStorage.removeItem(claimKey);
    } catch { /* Retain the claim in memory in storage-restricted tabs. */ }
  }
  function productButton(label, action, cls = 'quiet') {
    const button = el('button', cls, label);
    button.type = 'button';
    button.onclick = async () => {
      if (button.disabled) return;
      button.disabled = true;
      try { await action(); }
      catch (error) { report(error.message); }
      finally { button.disabled = false; }
    };
    return button;
  }
  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const graphic = document.createElementNS(ns, 'svg');
    for (const [key, value] of Object.entries({
      class: 'icon', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
      'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
      'aria-hidden': 'true', focusable: 'false'
    })) graphic.setAttribute(key, value);
    const use = document.createElementNS(ns, 'use');
    use.setAttribute('href', '#tabler-' + name);
    graphic.append(use);
    return graphic;
  }

  function dashButton(label, action, { cls = 'btn', symbol } = {}) {
    const button = productButton(label, action, cls);
    if (symbol) button.prepend(icon(symbol));
    return button;
  }

  function empty(title, description, symbol) {
    const state = el('div', 'empty');
    if (symbol) {
      const picture = el('div', 'empty-icon');
      picture.append(icon(symbol));
      state.append(picture);
    }
    state.append(el('p', 'empty-title', title));
    if (description) state.append(el('p', 'empty-subtitle text-secondary mb-0', description));
    return state;
  }

  function formatDate(at, options = { dateStyle: 'medium' }) {
    if (at === null || at === undefined || at === '') return '';
    const date = new Date(at);
    return Number.isNaN(date.valueOf()) ? '' : new Intl.DateTimeFormat(locale(), options).format(date);
  }

  function currency(amount, code) {
    return new Intl.NumberFormat(locale(), { style:'currency', currency:code }).format(amount / 100);
  }

  function badge(text, tone) {
    return el('span', `badge bg-${tone}-lt text-${tone}-emphasis`, text);
  }

  function setSettingsTab(tab) {
    $('settings-account').hidden = tab !== 'account';
    $('settings-billing').hidden = tab !== 'billing';
    for (const button of document.querySelectorAll('[data-settings-tab]')) {
      const selected = button.dataset.settingsTab === tab;
      button.classList.toggle('active', selected);
      if (selected) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
  }

  function showSection(section, { focus = true, preserveOrder = false } = {}) {
    if (focus) $('dashboard-feedback').textContent = '';
    if (section !== 'ask' && recording?.state === 'recording') recording.stop();
    for (const panel of document.querySelectorAll('[data-dashboard-panel]')) panel.hidden = panel.dataset.dashboardPanel !== section;
    for (const button of document.querySelectorAll('#dashboard-nav button')) {
      const selected = button.dataset.section === section;
      button.closest('.nav-item').classList.toggle('active', selected);
      if (selected) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    if (!preserveOrder && section !== 'deals' && new URLSearchParams(location.search).has('order')) history.replaceState(null, '', '/');
    if (focus) {
      const toggle = document.querySelector('#workspace .navbar-toggler');
      if (toggle.getAttribute('aria-expanded') === 'true' && matchMedia('(max-width: 991.98px)').matches) {
        const menu = $('dashboard-sidebar-menu');
        if (menu.classList.contains('collapsing')) menu.addEventListener('shown.bs.collapse', () => toggle.click(), { once:true });
        else toggle.click();
      }
      document.querySelector('.scrollport').scrollTop = 0;
      document.querySelector('[data-dashboard-panel="' + section + '"] h1').focus({ preventScroll: true });
    }
  }
  for (const button of document.querySelectorAll('#workspace [data-section],#workspace [data-go-section]')) {
    button.onclick = () => showSection(button.dataset.section || button.dataset.goSection);
  }
  for (const button of document.querySelectorAll('[data-settings-tab]')) button.onclick = () => setSettingsTab(button.dataset.settingsTab);

  function cardTable(title, columns, records, noRows) {
    if (!records.length) return noRows;
    const region = el('div', 'table-responsive');
    region.tabIndex = 0;
    region.setAttribute('role', 'region');
    region.setAttribute('aria-label', title);
    const table = el('table', 'table table-vcenter table-mobile-md card-table');
    const head = el('thead'), headers = el('tr'), body = el('tbody');
    for (const label of columns) {
      const th = el('th', '', label);
      th.scope = 'col';
      headers.append(th);
    }
    head.append(headers);
    for (const record of records) {
      const row = el('tr');
      record.forEach((value, index) => {
        const td = el('td');
        if (columns[index]) td.dataset.label = columns[index];
        td.append(value ?? '—');
        row.append(td);
      });
      body.append(row);
    }
    table.append(head, body);
    region.append(table);
    return region;
  }

  function renderApprovals(orders) {
    const rows = orders.map(order => {
      const row = el('div', 'list-group-item');
      const content = el('div', 'd-flex gap-2 align-items-center');
      const label = el('div', 'flex-fill');
      label.append(el('div', 'fw-semibold', order.terms.product || t('untitled')), el('div', 'text-secondary small', t('version', { v:order.version })));
      content.append(label, dashButton('Review', () => openOrder(order.id, true), { cls:'btn btn-sm', symbol:'chevron-right' }));
      row.append(content);
      return row;
    });
    $('dashboard-approvals').replaceChildren(...(rows.length ? rows : [empty('No pending approvals', 'Deals that need your approval appear here.', 'circle-check')]));
  }

  function renderPayments(orders) {
    const verified = orders.filter(order => order.status === 'paid' && order.payment);
    verified.sort((a, b) => (Number(new Date(b.payment.at ?? b.payment.paidAt)) || 0) - (Number(new Date(a.payment.at ?? a.payment.paidAt)) || 0));
    const pending = orders.filter(order => ['approved', 'checkout_creating', 'checkout_open'].includes(order.status));
    const paymentRow = order => [
      el('span', 'fw-semibold', order.terms.product || t('untitled')),
      currency(order.payment.amount, order.payment.currency),
      order.payment.currency.toUpperCase(),
      formatDate(order.payment.at ?? order.payment.paidAt) || 'Unavailable',
      badge('Verified', 'success'),
      dashButton('Open deal', () => openOrder(order.id, true), { cls:'btn btn-sm' }),
    ];
    const columns = ['Deal', 'Deposit', 'Currency', 'Date', 'Status', ''];
    const noPayments = () => empty('No verified deposits', 'Payments appear after Stripe confirms them.', 'credit-card');
    $('payment-list').replaceChildren(cardTable('Stripe transactions', columns, verified.map(paymentRow), noPayments()));
    $('dashboard-payments').replaceChildren(cardTable('Recent Stripe transactions', columns, verified.slice(0, 4).map(paymentRow), noPayments()));
    const pendingRecords = pending.map(order => [
      el('span', 'fw-semibold', order.terms.product || t('untitled')),
      order.quote ? currency(order.quote.deposit, order.quote.currency) : null,
      badge(t('s_' + order.status), 'warning'),
      dashButton('Open deal', () => openOrder(order.id, true), { cls:'btn btn-sm' }),
    ]);
    $('pending-payment-list').replaceChildren(cardTable('Awaiting payment', ['Deal', 'Deposit due', 'Status', ''], pendingRecords,
      empty('No pending deposits', 'Approved Living Deals appear here until payment is verified.', 'clock')));
  }

  function renderMetrics() {
    const target = $('overview-metrics');
    const seller = account?.role === 'seller' && data && Object.hasOwn(data, 'profile');
    $('overview-metrics-wrap').hidden = !seller;
    if (!seller) return;
    if (!metrics) {
      target.replaceChildren(el('p', 'text-secondary', metricsError || 'Loading business metrics…'));
      return;
    }
    const count = new Intl.NumberFormat(locale());
    const tiles = [
      ['New enquiries', count.format(metrics.enquiries.new), count.format(metrics.enquiries.total) + ' received', 'inbox', 'primary'],
      ['Living Deals', count.format(metrics.orders.total), count.format(metrics.orders.fromEnquiries) + ' from enquiries', 'file-invoice', 'primary'],
      ['Active checkouts', count.format(metrics.orders.awaitingPayment), count.format(metrics.orders.approved) + ' approved', 'clock', 'warning'],
      ['Verified deposits', currency(metrics.payments.amountMinor, metrics.payments.currency), count.format(metrics.payments.verified) + ' verified · Sandbox', 'coins', 'success']
    ];
    target.replaceChildren(...tiles.map(([label, value, detail, glyph, tone]) => {
      const col = el('div', 'col-12 col-sm-6 col-xl-3');
      const card = el('article', 'card');
      const body = el('div', 'card-body');
      const row = el('div', 'd-flex align-items-center gap-3');
      const symbol = el('div', `avatar bg-${tone}-lt text-${tone}-emphasis`);
      symbol.append(icon(glyph));
      const copy = el('div');
      copy.append(el('div', 'subheader', label), el('div', 'h1 mb-0', value));
      row.append(symbol, copy);
      body.append(row, el('div', 'text-secondary small mt-2', detail));
      card.append(body); col.append(card);
      return col;
    }));
  }

  async function copyLink(url) {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        $('business-link-feedback').textContent = 'Link copied.';
        return;
      } catch { /* Keep the selectable URL available. */ }
    }
    $('business-url').select();
    $('business-link-feedback').textContent = 'Link selected. Copy it from the field.';
  }
  function renderLink() {
    const container = $('business-link-content');
    if (!data.enquiryLink) {
      container.replaceChildren(dashButton('Set up business profile', openProfile, { cls:'btn btn-primary', symbol:'link' }));
      return;
    }
    const link = data.enquiryLink, field = el('input', 'form-control');
    field.id = 'business-url';
    field.readOnly = true;
    field.value = link;
    field.setAttribute('aria-label', 'Permanent business link');
    const actions = el('div', 'btn-list mt-3');
    actions.append(dashButton('Copy link', () => copyLink(link), { cls:'btn btn-sm', symbol:'copy' }));
    const preview = el('a', 'btn btn-sm', 'Open public page');
    preview.prepend(icon('external-link'));
    preview.href = link; preview.target = '_blank'; preview.rel = 'noopener';
    actions.append(dashButton('Share', async () => {
      if (!navigator.share) return copyLink(link);
      try { await navigator.share({ title:data.profile.businessName, url:link }); }
      catch (error) { if (error.name !== 'AbortError') await copyLink(link); }
    }, { cls:'btn btn-sm', symbol:'share' }), preview);
    container.replaceChildren(field, actions);
  }

  async function convert(id, claimToken) {
    const order = await api('enquiries/' + encodeURIComponent(id) + '/convert', claimToken ? { claimToken } : {});
    await openOrder(order.id);
    if (claimToken) setClaim(null);
    await loadSales(true);
  }

  function enquiryState(entry) {
    const [label, tone] = {
      new:['New', 'primary'], converted:['Living Deal', 'success'], archived:['Archived', 'secondary']
    }[entry.status] || [entry.status, 'secondary'];
    return badge(label, tone);
  }

  function renderEnquiryDetail({ focus = false } = {}) {
    const target = $('enquiry-detail');
    const entry = inbox?.find(item => item.id === enquiryId);
    target.hidden = !entry;
    if (!entry) { target.replaceChildren(); return; }
    const card = el('section', 'card');
    const head = el('div', 'card-header gap-2');
    const title = el('h2', 'card-title mb-0', entry.company || entry.name);
    title.tabIndex = -1;
    head.append(title, enquiryState(entry));
    const details = el('div', 'card-body');
    const facts = el('dl', 'row mb-3');
    const pairs = [
      ['Buyer', entry.name], ['Company', entry.company], ['Product', entry.product],
      ['Quantity', entry.quantity?.toLocaleString(locale())], ['Destination', entry.country], ['Received', formatDate(entry.at)]
    ];
    for (const [label, value] of pairs.filter(([, value]) => value)) facts.append(el('dt', 'col-5 col-sm-3', label), el('dd', 'col-7 col-sm-9', value));
    const message = el('p', 'dash-enquiry-message', entry.message);
    message.lang = entry.language;
    details.append(facts, el('h3', 'h4', 'Buyer message'), message);
    const actions = el('div', 'card-footer');
    const buttons = el('div', 'btn-list');
    if (entry.email && account.role === 'seller') {
      const address = el('a', 'btn', 'Email buyer');
      address.href = 'mailto:' + entry.email;
      address.prepend(icon('mail'));
      buttons.append(address);
    }
    if (entry.orderId) buttons.append(dashButton('Open Living Deal', () => openOrder(entry.orderId, true), { cls:'btn btn-primary' }));
    else if (entry.status === 'new' && account.role === 'buyer') {
      buttons.append(dashButton('Open Living Deal', () => convert(entry.id), { cls:'btn btn-primary' }));
    } else if (entry.status === 'new') {
      buttons.append(dashButton('Archive enquiry', async () => {
        await api('enquiries/' + encodeURIComponent(entry.id) + '/archive', {});
        await loadSales(true);
      }, { symbol:'archive' }));
      actions.append(el('p', 'text-secondary mb-2', 'The buyer can open a Living Deal from this enquiry.'));
    }
    actions.append(buttons);
    actions.hidden = !buttons.childElementCount;
    card.append(head, details, actions);
    target.replaceChildren(card);
    if (focus) { title.focus({ preventScroll:true }); target.scrollIntoView({ block:'nearest' }); }
  }

  function renderEnquiries() {
    const show = ['dashboard-recent', 'enquiry-inbox'];
    if (!data || !Object.hasOwn(data, 'profile') || !inbox) {
      const message = !data || !Object.hasOwn(data, 'profile') ? 'Enquiries require the sales lifecycle backend.' : inboxError || 'Loading enquiries…';
      for (const target of show) $(target).replaceChildren(el('p', 'card-body text-secondary mb-0', message));
      return;
    }
    const none = () => empty('No enquiries yet', account.role === 'seller' ? 'Requests submitted through your business link will appear here.' : 'Your submitted enquiries will appear here.', 'inbox');
    for (const [key, compact] of [['dashboard-recent', true], ['enquiry-inbox', false]]) {
      const entries = compact ? inbox.slice(0, 4) : inbox;
      const records = entries.map(entry => {
        const buyer = el('div');
        buyer.append(el('div', 'fw-semibold', entry.name));
        if (entry.company && entry.company !== entry.name) buyer.append(el('div', 'text-secondary small', entry.company));
        const detail = dashButton('View enquiry', () => {
          enquiryId = entry.id;
          if (compact) showSection('enquiries');
          renderEnquiryDetail({ focus:true });
        }, { cls:'btn btn-sm' });
        return compact
          ? [buyer, entry.product || null, enquiryState(entry), detail]
          : [buyer, entry.product || null, entry.quantity?.toLocaleString(locale()), entry.country || null, formatDate(entry.at) || null, enquiryState(entry), detail];
      });
      const columns = compact ? ['Buyer', 'Product', 'Status', ''] : ['Buyer', 'Product', 'Quantity', 'Destination', 'Received', 'Status', ''];
      $(key).replaceChildren(cardTable(compact ? 'Recent enquiries' : 'Enquiry inbox', columns, records, none()));
    }
    renderEnquiryDetail();
  }

  async function loadSales(force = false) {
    if (!data || !Object.hasOwn(data, 'profile') || (!force && (loadingSales || Date.now() - lastFetch < 7000))) return;
    if (force && loadingSales) await loadingSales;
    const owner = account.id;
    lastFetch = Date.now();
    loadingSales = Promise.allSettled([
      api('enquiries'),
      account.role === 'seller' ? api('metrics') : Promise.resolve(null)
    ]).then(([enquiriesResult, metricsResult]) => {
      if (owner !== account?.id) return;
      const newInbox = enquiriesResult.status === 'fulfilled' ? enquiriesResult.value.enquiries : inbox;
      const newMetrics = metricsResult.status === 'fulfilled' ? metricsResult.value : metrics;
      const newInboxError = enquiriesResult.status === 'rejected' ? 'Couldn’t load enquiries. Reconnecting…' : '';
      const newMetricsError = metricsResult.status === 'rejected' ? 'Couldn’t load metrics. Reconnecting…' : '';
      if (JSON.stringify(newInbox) !== JSON.stringify(inbox) || newInboxError !== inboxError) {
        inbox = newInbox; inboxError = newInboxError; renderEnquiries();
      }
      const values = result => result && [result.enquiries, result.orders, result.payments];
      if (JSON.stringify(values(newMetrics)) !== JSON.stringify(values(metrics)) || newMetricsError !== metricsError) {
        metrics = newMetrics; metricsError = newMetricsError; renderMetrics();
      }
    }).finally(() => { loadingSales = false; });
    await loadingSales;
  }

  function renderAccount(next, selection) {
    data = next;
    const newAccount = next.user.id !== account?.id;
    account = next.user;
    if (newAccount) {
      inbox = null; metrics = null; lastFetch = 0; enquiryId = ''; chatSelected = ''; chatKey = '';
      const query = new URLSearchParams(location.search);
      showSection(query.has('order') ? 'deals' : query.has('billing') ? 'settings' : 'overview', { focus:false, preserveOrder:true });
      renderEnquiries(); renderMetrics();
    }
    const signature = JSON.stringify([account, selection, next.ai, next.profile, next.billing, next.enquiryLink, next.orders.map(order => [order.id, order.revision])]);
    if (signature === dataKey) { void loadSales(); return; }
    dataKey = signature;
    const seller = account.role === 'seller';
    const name = account.name || '';
    const initials = (name || account.email).split(/[\s@]+/).slice(0, 2).map(part => [...part][0]).join('').toLocaleUpperCase(locale());
    const greeting = name ? t('dashboardWelcome', { name }) : t('dashboardWelcomeAnon');
    $('dashboard-greeting').textContent = next.profile?.businessName || greeting;
    $('dashboard-intro').textContent = next.profile?.businessName ? greeting : seller ? 'Manage enquiries, agreements and deposits.' : 'Follow your enquiries, agreements and deposits.';
    $('dashboard-user').textContent = name || account.email;
    $('dashboard-role').textContent = t(account.role);
    $('dashboard-initials').textContent = $('settings-initials').textContent = initials;
    $('settings-email').textContent = account.email;
    $('settings-language').value = { en:'English', fr:'Français', ta:'தமிழ்' }[account.language] || account.language;
    $('settings-profile').hidden = !seller;
    $('settings-business').value = next.profile?.businessName || '';
    $('settings-location').value = next.profile ? [next.profile.city, next.profile.region, next.profile.country].filter(Boolean).join(', ') : '';
    $('billing-tab').hidden = !next.billing;
    if (newAccount) setSettingsTab(next.billing && new URLSearchParams(location.search).has('billing') ? 'billing' : 'account');
    $('inbox-intro').textContent = seller ? 'Buyer requests sent to your business link.' : 'Follow up on the enquiries you’ve submitted.';
    $('business-link-card').hidden = !seller || !Object.hasOwn(next, 'profile');
    if (seller && Object.hasOwn(next, 'profile')) renderLink();

    const orders = next.orders;
    renderChatSelector(orders, selection);
    renderChat();
    $('deal-empty').hidden = Boolean(orders.length);
    $('deal-list-column').hidden = !orders.length;
    const approvals = orders.filter(order => order.status === 'draft' && order.quote?.complete && order.approvals[account.role] !== order.version);
    renderApprovals(approvals.slice(0, 4));
    renderPayments(orders);
    void loadSales();
  }

  function askOrder() { return data?.orders.find(order => order.id === $('ask-deal').value); }
  function canSend(order) { return order && ['draft', 'approved'].includes(order.status) && data.ai; }
  function chatNotice(message = '', state = 'idle') {
    $('ask-status').textContent = message;
    $('dashboard-face').dataset.state = state;
  }
  function updateChatControls(order) {
    const editable = !!canSend(order);
    $('ask-send').disabled = !editable || sending || !!recording || transcribing;
    $('ask-text').disabled = !editable || sending || transcribing;
    const canRecord = Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
    $('ask-record').disabled = !editable || sending || transcribing || !canRecord;
    $('ask-record').title = canRecord ? '' : 'Microphone recording is unavailable in this browser.';
    $('ask-deal').disabled = askingForMic || !!recording || transcribing || sending;
    for (const button of $('ask-deal-list').querySelectorAll('button')) button.disabled = $('ask-deal').disabled;
    $('ask-record').setAttribute('aria-pressed', String(!!recording));
    $('ask-record').setAttribute('aria-label', recording ? 'Stop recording' : 'Record a voice message');
    $('ask-record').replaceChildren(icon(recording ? 'microphone-off' : 'microphone'));
  }
  function renderChatSelector(orders, selection) {
    const select = $('ask-deal');
    const chosen = select.value || chatSelected || selection || orders[0]?.id;
    const prompt = el('option', '', orders.length ? 'Choose a Living Deal' : 'No Living Deals yet');
    prompt.value = '';
    select.replaceChildren(prompt, ...orders.map(order => {
      const option = el('option', '', order.terms.product || t('untitled'));
      option.value = order.id;
      return option;
    }));
    if (orders.some(order => order.id === chosen)) select.value = chosen;
    chatSelected = select.value;
    $('ask-deal-list').replaceChildren(...orders.map(order => {
      const selected = order.id === select.value;
      const button = el('button', 'nav-link w-100 text-start p-3' + (selected ? ' active' : ''));
      button.type = 'button';
      const row = el('span', 'row g-2 align-items-center w-100');
      const graphic = el('span', 'col-auto');
      const avatar = el('span', 'avatar avatar-sm bg-primary-lt text-primary');
      avatar.append(icon('file-description')); graphic.append(avatar);
      const copy = el('span', 'col text-truncate');
      copy.append(el('span', 'd-block fw-semibold text-truncate', order.terms.product || t('untitled')),
        el('small', 'd-block text-secondary text-truncate', t('s_' + order.status)));
      row.append(graphic, copy); button.append(row);
      if (selected) button.setAttribute('aria-current', 'true');
      button.onclick = () => changeChat(order.id);
      return button;
    }));
  }
  function changeChat(id) {
    if ($('ask-deal').disabled) return;
    chatSelected = id;
    $('ask-deal').value = id;
    $('ask-text').value = '';
    chatKey = '';
    renderChatSelector(data.orders, id);
    renderChat();
  }
  function renderChat(order = askOrder()) {
    const target = $('ask-messages');
    $('ask-thread-title').textContent = order?.terms.product || 'Conversation';
    $('ask-thread-meta').textContent = order ? t('s_' + order.status) : '';
    $('ask-open-deal').hidden = !order;
    updateChatControls(order);
    const key = JSON.stringify([order?.id, order?.revision, account?.language, data?.ai]);
    if (chatKey === key) return;
    chatKey = key;
    if (!order) {
      target.replaceChildren(empty('Choose a Living Deal', 'Your deal messages and translations will appear here.', 'message-circle'));
      chatNotice(data?.orders.length ? '' : 'Open an enquiry as a Living Deal to start.');
      return;
    }
    if (!order.messages.length) target.replaceChildren(empty('No messages yet', 'Send a deal message to start a conversation.', 'message-circle'));
    else target.replaceChildren(...order.messages.map(message => {
      const mine = message.role === account.role;
      const row = el('div', 'row align-items-end' + (mine ? ' justify-content-end' : ''));
      const column = el('div', 'col-11 col-lg-8 col-xl-7');
      const bubble = el('article', 'chat-bubble' + (mine ? ' chat-bubble-me' : ''));
      const title = el('div', 'chat-bubble-title'), meta = el('div', 'row');
      meta.append(el('div', 'col chat-bubble-author', order.parties[message.role].name || t(message.role)),
        el('div', 'col-auto chat-bubble-date', formatDate(message.at, { dateStyle:'medium', timeStyle:'short' })));
      title.append(meta);
      const body = el('div', 'chat-bubble-body');
      const translated = message.translations?.[account.language] || message.original;
      body.append(el('p', 'mb-0', translated));
      if (translated !== message.original) {
        const original = el('details', 'mt-2');
        original.append(el('summary', '', t('original')), el('p', 'mb-0', message.original)); body.append(original);
      }
      if (mine && message.clarification) body.append(el('p', 'mt-2 mb-0 fw-semibold', message.clarification));
      if (Object.keys(message.proposal || {}).length) {
        const proposal = el('div', 'mt-2');
        if (message.appliedVersion) proposal.append(badge(t('applied', { v:message.appliedVersion }), 'success'));
        else if (message.version === order.version) proposal.append(dashButton('Review proposed terms', () => openOrder(order.id), { cls:'btn btn-sm' }));
        else proposal.append(el('div', 'small text-secondary', t('outdated')));
        body.append(proposal);
      }
      bubble.append(title, body); column.append(bubble); row.append(column);
      return row;
    }));
    $('ask-transcript').scrollTop = $('ask-transcript').scrollHeight;
    if (!sending && !recording && !transcribing) {
      chatNotice(!data.ai ? 'AI is unavailable. You can enter terms directly in a deal.' : canSend(order) ? '' : 'This deal is read-only. You can still review its conversation.');
    }
  }

  $('ask-deal').onchange = event => changeChat(event.target.value);
  $('ask-open-deal').onclick = async () => {
    const order = askOrder();
    if (!order) return;
    try { await openOrder(order.id, true); }
    catch (error) { chatNotice(error.message, 'attention'); }
  };
  $('ask-form').onsubmit = async event => {
    event.preventDefault();
    const order = askOrder(), text = $('ask-text').value.trim();
    if (sending || !text || !canSend(order)) return;
    sending = true;
    updateChatControls(order);
    chatNotice('Sending your deal message…', 'working');
    try {
      const saved = await sendMessage(order.id, text);
      $('ask-text').value = '';
      renderChat(saved);
      chatNotice();
    } catch (error) {
      chatNotice([502,503,504].includes(error.status)
        ? 'Deloa couldn’t process this message. Your draft is still here.'
        : error.message, 'attention');
    } finally { sending = false; updateChatControls(askOrder()); }
  };

  $('ask-record').onclick = async () => {
    if (recording?.state === 'recording') { recording.stop(); return; }
    if (recording) return;
    const order = askOrder();
    if (askingForMic || !canSend(order)) return;
    askingForMic = true;
    updateChatControls(order);
    try {
      recording = await recordAudio(async blob => {
        recording = null;
        if ($('dash-ask').hidden) { updateChatControls(askOrder()); chatNotice(); return; }
        transcribing = true;
        updateChatControls(order);
        chatNotice(t('transcribing'), 'working');
        try {
          const result = await api('orders/' + encodeURIComponent(order.id) + '/voice', blob, blob.type);
          $('ask-text').value = result.text;
          chatNotice(t('transcribed'));
        } catch (error) { chatNotice(error.message, 'attention'); }
        finally { transcribing = false; updateChatControls(askOrder()); }
      });
      if ($('dash-ask').hidden) recording.stop();
      else chatNotice(t('m_listening'), 'listening');
    } catch { chatNotice(t('micDenied'), 'attention'); }
    finally { askingForMic = false; updateChatControls(askOrder()); }
  };

  function renderPublic() {
    const knownClaim = Boolean(claim?.id), seller = publicUser?.role === 'seller';
    $('public-form').hidden = !publicSeller || knownClaim || seller;
    $('public-claim').hidden = !knownClaim || seller;
    $('claim-signin').hidden = Boolean(publicUser);
    $('public-back').hidden = !publicUser;
    if (knownClaim) $('public-feedback').textContent = seller
      ? 'This enquiry needs a buyer account. Sign out before continuing.'
      : publicUser ? 'Enquiry sent. You can now open a Living Deal.' : 'Enquiry sent. Create a buyer account or sign in to open a Living Deal.';
    else if (seller) $('public-feedback').textContent = 'Sign out to send an enquiry as a buyer.';
  }

  async function loadPublic(user) {
    publicUser = user;
    claim ??= claimFromTab();
    $('public-feedback').textContent = 'Loading business profile…';
    $('public-form').hidden = true;
    $('public-claim').hidden = true;
    try {
      const { seller } = await api('public/sellers/' + encodeURIComponent(slug));
      publicSeller = seller;
      $('public-company').textContent = seller.businessName;
      $('public-location').textContent = [seller.city, seller.region, seller.country].filter(Boolean).join(', ');
      $('public-description').textContent = seller.description;
      const pairs = [
        ['Products', seller.products.join(', ')],
        ['Minimum order', seller.minOrder],
        ['Lead time', seller.leadDays ? seller.leadDays + ' days' : ''],
        ['Languages', seller.languages.map(code => ({ en:'English', fr:'Français', ta:'தமிழ்' })[code]).join(', ')]
      ];
      $('public-facts').replaceChildren(...pairs.filter(([, value]) => value).map(([label, value]) => {
        const row = el('div');
        row.append(el('dt', '', label), el('dd', '', String(value)));
        return row;
      }));
      const form = $('public-form');
      form.elements.name.value = user?.name || form.elements.name.value;
      form.elements.email.value = user?.email || form.elements.email.value;
      form.elements.language.value = user?.language || form.elements.language.value;
      $('public-feedback').textContent = '';
      renderPublic();
    } catch (error) { $('public-feedback').textContent = error.message; }
  }

  $('public-form').onsubmit = async event => {
    event.preventDefault();
    const submit = event.submitter;
    submit.disabled = true;
    const payload = Object.fromEntries(new FormData(event.target));
    if (payload.quantity) payload.quantity = Number(payload.quantity); else delete payload.quantity;
    $('public-feedback').textContent = 'Sending your enquiry…';
    try {
      const response = await api('public/sellers/' + encodeURIComponent(slug) + '/enquiries', payload);
      const { name, email, language } = payload;
      setClaim({ id:response.id, claimToken:response.claimToken, identity:{ name, email, language } });
      renderPublic();
      $('claim-continue').focus();
    } catch (error) { $('public-feedback').textContent = error.message; }
    finally { submit.disabled = false; }
  };
  function beginAuth(login) {
    const fields = $('public-form').elements;
    const identity = claim?.identity ?? { name:fields.name.value, email:fields.email.value, language:fields.language.value };
    openBuyerAuth(login, identity);
  }
  $('claim-signin').onclick = () => beginAuth(true);
  $('claim-continue').onclick = async event => {
    if (!claim?.id) return;
    if (!publicUser) return beginAuth(false);
    const button = event.currentTarget;
    button.disabled = true;
    try { await convert(claim.id, claim.claimToken); }
    catch (error) { $('public-feedback').textContent = error.message; }
    finally { button.disabled = false; }
  };
  async function claimAfterAuth(user) {
    publicUser = user;
    if (!claim?.id || user.role !== 'buyer') throw new Error('Sign in with a buyer account to open this enquiry.');
    await convert(claim.id, claim.claimToken);
  }

  return { slug, showSection, renderAccount, loadPublic, claimAfterAuth };
};
