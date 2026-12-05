// Sales lifecycle views. The server owns enquiries, agreement terms and payments.
window.createDeloaSales = function createDeloaSales({ $, el, api, money, t, locale, openOrder, sendMessage, openBuyerAuth, openProfile, report }) {
  const slug = new URLSearchParams(location.search).get('seller');
  const claimKey = 'deloa.enquiry.claim.' + slug;
  let claim, publicSeller, publicUser, account, data, inbox, metrics, dataKey = '';
  let loadingSales = false, lastFetch = 0, sending = false;
  let inboxError = '', metricsError = '';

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
  function empty(text) { return el('p', 'product-empty', text); }
  function formatDate(at) { return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium' }).format(at); }

  function showSection(section, { focus = true, preserveOrder = false } = {}) {
    if (focus) $('dashboard-feedback').textContent = '';
    for (const panel of document.querySelectorAll('[data-dashboard-panel]')) panel.hidden = panel.dataset.dashboardPanel !== section;
    for (const button of document.querySelectorAll('#dashboard-nav button')) {
      if (button.dataset.section === section) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    if (section === 'overview' || section === 'ask') $(section === 'overview' ? 'ask-home' : 'ask-page').append($('ask-card'));
    if (!preserveOrder && section !== 'deals' && new URLSearchParams(location.search).has('order')) history.replaceState(null, '', '/');
    if (focus) {
      document.querySelector('.scrollport').scrollTop = 0;
      document.querySelector('[data-dashboard-panel="' + section + '"] h1').focus({ preventScroll: true });
    }
  }
  for (const button of document.querySelectorAll('[data-section],[data-go-section]')) {
    button.onclick = () => showSection(button.dataset.section || button.dataset.goSection);
  }

  function orderRows(orders, target, none, { payment = false, agreement = false } = {}) {
    const rows = orders.map(order => {
      const name = order.terms.product || t('untitled');
      const state = t('s_' + order.status);
      const amount = order.status === 'paid' && order.payment ? ' · ' + money(order.payment.amount) : '';
      const row = el('div', 'dashboard-row');
      const copy = el('div');
      copy.append(el('strong', '', name), el('small', '', state + (payment ? amount : '')));
      row.append(copy, productButton('Open deal', () => openOrder(order.id, payment || agreement)));
      return row;
    });
    $(target).replaceChildren(...(rows.length ? rows : [empty(none)]));
  }

  function renderMetrics() {
    const target = $('overview-metrics');
    if (account?.role !== 'seller' || !data || !Object.hasOwn(data, 'profile')) { target.replaceChildren(); return; }
    if (!metrics) {
      target.replaceChildren(empty(metricsError || 'Loading business metrics…'));
      return;
    }
    const count = new Intl.NumberFormat(locale());
    const tiles = [
      ['New enquiries', count.format(metrics.enquiries.new), count.format(metrics.enquiries.total) + ' received'],
      ['Living Deals', count.format(metrics.orders.total), count.format(metrics.orders.fromEnquiries) + ' from enquiries'],
      ['Awaiting payment', count.format(metrics.orders.awaitingPayment), count.format(metrics.orders.approved) + ' approved and ready for checkout'],
      ['Verified deposits', money(metrics.payments.amountMinor), count.format(metrics.payments.verified) + ' confirmed · Stripe test mode']
    ];
    target.replaceChildren(...tiles.map(([label, value, detail]) => {
      const card = el('article', 'product-card metric-card');
      card.append(el('p', '', label), el('strong', '', value), el('small', '', detail));
      return card;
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
      container.replaceChildren(productButton('Set up business profile', openProfile, 'primary'));
      return;
    }
    const link = data.enquiryLink, field = el('input');
    field.id = 'business-url';
    field.readOnly = true;
    field.value = link;
    field.setAttribute('aria-label', 'Permanent business link');
    const actions = el('div', 'business-link-actions');
    const preview = el('a', '', 'Open public page');
    preview.href = link; preview.target = '_blank'; preview.rel = 'noopener';
    actions.append(productButton('Copy link', () => copyLink(link)), productButton('Share', async () => {
      if (!navigator.share) return copyLink(link);
      try { await navigator.share({ title: data.profile.businessName, url: link }); }
      catch (error) { if (error.name !== 'AbortError') await copyLink(link); }
    }), preview);
    container.replaceChildren(field, actions);
  }

  async function convert(id, claimToken) {
    const order = await api('enquiries/' + encodeURIComponent(id) + '/convert', claimToken ? { claimToken } : {});
    await openOrder(order.id);
    if (claimToken) setClaim(null);
    await loadSales(true);
  }

  function renderEnquiries() {
    if (!data || !Object.hasOwn(data, 'profile')) {
      $('dashboard-recent').replaceChildren(empty('Enquiries require the sales lifecycle backend.'));
      $('enquiry-inbox').replaceChildren(empty('Enquiries require the sales lifecycle backend.'));
      return;
    }
    if (!inbox) {
      const message = inboxError || 'Loading enquiries…';
      $('dashboard-recent').replaceChildren(empty(message));
      $('enquiry-inbox').replaceChildren(empty(message));
      return;
    }
    const row = (entry, compact) => {
      const shell = el('article', compact ? 'dashboard-row' : 'enquiry-row');
      const copy = el('div');
      copy.append(el('strong', '', entry.company || entry.name), el('small', '', [entry.product, entry.country, formatDate(entry.at)].filter(Boolean).join(' · ')));
      const badge = el('span', 'product-badge', { new: 'New', converted: 'Living Deal', archived: 'Archived' }[entry.status]);
      if (!compact) {
        if (account.role === 'seller') {
          const address = el('a', 'enquiry-email', entry.email);
          address.href = 'mailto:' + entry.email;
          copy.append(address);
        }
        const message = el('p', 'enquiry-message', entry.message);
        message.lang = entry.language;
        copy.append(message);
      }
      shell.append(copy, badge);
      if (!compact) {
        const actions = el('div', 'enquiry-actions');
        if (entry.orderId) actions.append(productButton('Open Living Deal', () => openOrder(entry.orderId)));
        else if (entry.status === 'new' && account.role === 'buyer') actions.append(productButton('Open Living Deal', () => convert(entry.id), 'primary'));
        else if (entry.status === 'new') {
          actions.append(el('small', '', 'The buyer can open a Living Deal from their enquiry.'));
          actions.append(productButton('Archive enquiry', async () => {
            await api('enquiries/' + encodeURIComponent(entry.id) + '/archive', {});
            await loadSales(true);
          }));
        }
        if (actions.childElementCount) shell.append(actions);
      }
      return shell;
    };
    const none = account.role === 'seller' ? 'New buyer enquiries will appear here.' : 'Your submitted enquiries will appear here.';
    $('dashboard-recent').replaceChildren(...(inbox.length ? inbox.slice(0, 3).map(entry => row(entry, true)) : [empty(none)]));
    $('enquiry-inbox').replaceChildren(...(inbox.length ? inbox.map(entry => row(entry, false)) : [empty(none)]));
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
      inbox = null; metrics = null; lastFetch = 0;
      const query = new URLSearchParams(location.search);
      showSection(query.has('order') ? 'deals' : query.has('billing') ? 'settings' : 'overview', { focus:false, preserveOrder:true });
      renderEnquiries(); renderMetrics();
    }
    const signature = JSON.stringify([account, selection, next.ai, next.enquiryLink, next.orders.map(order => [order.id, order.revision])]);
    if (signature === dataKey) { void loadSales(); return; }
    dataKey = signature;
    const seller = account.role === 'seller';
    const name = account.name || next.profile?.businessName || '';
    $('dashboard-greeting').textContent = name ? t('hello', { name }) : t('helloAnon');
    $('dashboard-intro').textContent = seller ? 'Manage your enquiries, agreements and deposits.' : 'Follow your enquiries, agreements and deposits.';
    $('inbox-intro').textContent = seller ? 'Buyer requests sent to your business link.' : 'Follow up on the enquiries you’ve submitted.';
    $('business-link-card').hidden = !seller || !Object.hasOwn(next, 'profile');
    if (seller && Object.hasOwn(next, 'profile')) renderLink();

    const orders = next.orders, editable = orders.filter(order => ['draft', 'approved'].includes(order.status));
    const select = $('ask-deal');
    const selected = select.value || selection;
    const prompt = el('option', '', editable.length ? 'Choose a Living Deal' : 'No editable Living Deals');
    prompt.value = '';
    select.replaceChildren(prompt, ...editable.map(order => {
      const option = el('option', '', order.terms.product || t('untitled'));
      option.value = order.id;
      return option;
    }));
    if (editable.some(order => order.id === selected)) select.value = selected;
    for (const control of $('ask-form').elements) control.disabled = !editable.length;
    if (!sending) $('ask-status').textContent = !editable.length ? 'Open an enquiry as a Living Deal to start.' : next.ai ? '' : 'AI transcription and translation are unavailable. You can enter terms manually in a deal.';
    $('deal-empty').hidden = Boolean(orders.length);
    const approvals = orders.filter(order => order.status === 'draft' && order.quote?.complete && order.approvals[account.role] !== order.version);
    orderRows(approvals.slice(0, 4), 'dashboard-approvals', 'No terms need your approval.', { agreement:true });

    const paymentOrders = orders.filter(order => order.status !== 'draft');
    orderRows(paymentOrders.slice(0, 4), 'dashboard-payments', 'Payments will appear after both parties approve a deal.', { payment:true });
    orderRows(paymentOrders, 'payment-list', 'Payments will appear after both parties approve a deal.', { payment:true });
    void loadSales();
  }

  $('ask-form').onsubmit = async event => {
    event.preventDefault();
    if (sending) return;
    const text = $('ask-text').value.trim();
    if (!text) return;
    sending = true;
    const face = $('dashboard-face'), status = $('ask-status'), submit = event.submitter;
    submit.disabled = true;
    face.dataset.state = 'working'; status.textContent = 'Sending your deal message…';
    try {
      await sendMessage($('ask-deal').value, text);
      $('ask-text').value = '';
      face.dataset.state = 'idle'; status.textContent = '';
    } catch (error) {
      face.dataset.state = 'attention';
      status.textContent = [502,503,504].includes(error.status)
        ? 'Deloa couldn’t process this message. Your draft is still here. You can edit terms directly in the deal.'
        : error.message;
    } finally { sending = false; submit.disabled = false; }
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
      setClaim({ id:response.id, claimToken:response.claimToken });
      renderPublic();
      $('claim-continue').focus();
    } catch (error) { $('public-feedback').textContent = error.message; }
    finally { submit.disabled = false; }
  };
  function beginAuth(login) {
    const fields = $('public-form').elements;
    openBuyerAuth(login, { name:fields.name.value, email:fields.email.value, language:fields.language.value });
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
