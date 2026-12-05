// Run against a fresh sales-lifecycle server. Set STRIPE_TEST=1 only for a real Stripe sandbox.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

const base = process.env.DELOA_TEST_URL || 'http://127.0.0.1:4318';
const snapshots = process.env.DELOA_SCREENSHOTS;
const password = 'test-only-deloa-4592';
const company = 'Maison Loom · Browser test';
const unique = Date.now();
const sellerEmail = 'seller-' + unique + '@example.test';
const buyerEmail = 'buyer-' + unique + '@example.test';
const navigation = (page, name) => page.locator('#dashboard-nav').getByRole('button', { name, exact:true });
async function section(page, name) {
  const menu = page.getByRole('button', {name:'Toggle workspace navigation'});
  if (await menu.isVisible()) {
    await page.locator('#dashboard-sidebar-menu:not(.collapsing)').waitFor({state:'attached'});
    if (await menu.getAttribute('aria-expanded') !== 'true') await menu.click();
    await page.locator('#dashboard-sidebar-menu.show').waitFor();
  }
  await navigation(page, name).click();
}
async function shot(page, name) {
  if (snapshots) {
    await page.waitForTimeout(360);
    await page.screenshot({path:path.join(snapshots, name + '.png'), fullPage:false});
  }
}
async function data(context, endpoint) {
  const response = await context.request.get(base + '/api/' + endpoint);
  assert.equal(response.status(), 200, endpoint);
  return response.json();
}

async function checkoutControl(page, selector, timeout = 15000) {
  const end = Date.now() + timeout;
  do {
    for (const frame of page.frames()) {
      const input = frame.locator(selector).first();
      if (await input.isVisible().catch(() => false)) return input;
    }
    await page.waitForTimeout(180);
  } while (Date.now() < end);
  return null;
}

async function completeStripe(page, orderId) {
  assert.equal(new URL(page.url()).hostname, 'checkout.stripe.com');
  const number = await checkoutControl(page, 'input[autocomplete=cc-number], input[placeholder="Card number"], #cardNumber', 35000);
  assert.ok(number, 'Stripe sandbox card input did not appear');
  await shot(page, '18-stripe-checkout');
  await number.fill('4242424242424242');
  await (await checkoutControl(page, 'input[autocomplete=cc-exp], input[placeholder="MM / YY"], #cardExpiry')).fill('1234');
  await (await checkoutControl(page, 'input[autocomplete=cc-csc], input[placeholder="Security code"], #cardCvc')).fill('123');

  for (const prefix of ['shipping', 'billing']) {
    const name = await checkoutControl(page, '#' + prefix + 'Name, input[name="' + prefix + 'Name"]', 2500);
    if (name) await name.fill('Browser Test');
    const country = await checkoutControl(page, 'select#' + prefix + 'Country', 800);
    if (country && await country.isEnabled()) await country.selectOption('FR');
  }
  const address = await checkoutControl(page,'#shippingAddressLine1, input[autocomplete*="address-line1"], input[placeholder="Address"]');
  assert.ok(address, 'Stripe sandbox shipping address input did not appear');
  await address.fill('10 Rue de Rivoli');
  const manual = await checkoutControl(page, 'button:has-text("Enter address manually"), a:has-text("Enter address manually")', 4500);
  if (manual) await manual.click();
  const postcode = await checkoutControl(page, '#shippingPostalCode, input[autocomplete*="postal-code"], input[placeholder="Postal code"]', 4500);
  if (!postcode) {
    const suggestion = await checkoutControl(page, '[role=option]:has-text("Rivoli")', 6500);
    if (suggestion) await suggestion.click();
  } else {
    await postcode.fill('75001');
    const locality = await checkoutControl(page,'#shippingLocality, input[autocomplete*="address-level2"], input[placeholder="City"]');
    if (locality) await locality.fill('Paris');
  }
  const pay = await checkoutControl(page, 'button[type=submit]:has-text("Pay"), button:has-text("Pay"):not(:has-text("Apple"))');
  assert.ok(pay, 'Stripe sandbox Pay button did not appear');
  const providerMessages = [];
  page.on('requestfailed', request => {
    const origin = new URL(request.url()).hostname;
    if (origin.includes('stripe') || origin.includes('captcha')) providerMessages.push(origin + ' ' + request.failure()?.errorText);
  });
  page.on('response', response => {
    const address = new URL(response.url());
    if (response.status() >= 400 && address.hostname.includes('stripe')) providerMessages.push(address.hostname + ' ' + response.status());
  });
  await pay.click();
  try {
    await page.waitForURL(url => url.origin === base && url.searchParams.get('order') === orderId, { timeout:45000 });
    await page.waitForFunction(() => document.querySelector('#pane-deal').dataset.status === 'paid');
  } catch(error) {
    console.log('Stripe form feedback:', (await Promise.all(page.frames().map(frame => frame.locator('[role=alert]').allTextContents().catch(() => [])))).flat().filter(Boolean));
    console.log('Stripe browser diagnostics:', [...new Set(providerMessages)]);
    throw error;
  }
  await shot(page, '19-buyer-verified-deposit');
}

(async () => {
  if (snapshots) await fs.mkdir(snapshots, { recursive:true });
  const browser = await chromium.launch({ channel:'chrome', headless: process.env.DELOA_HEADED !== '1' });
  const scriptErrors = [];
  try {
    const sellerContext = await browser.newContext({ viewport:{width:1440,height:1000}, permissions:['clipboard-read','clipboard-write'] });
    const buyerContext = await browser.newContext({ viewport:{width:1280,height:1000} });
    const mobileContext = await browser.newContext({ viewport:{width:390,height:844}, isMobile:true, hasTouch:true, deviceScaleFactor:1 });
    const seller = await sellerContext.newPage(), buyer = await buyerContext.newPage(), mobile = await mobileContext.newPage();
    for (const page of [seller,buyer,mobile]) {
      page.on('pageerror', error => scriptErrors.push(error.message));
      page.on('console', message => {
        if (message.type() === 'error' && /content security policy|refused to apply/i.test(message.text())) scriptErrors.push(message.text());
      });
    }
    await seller.goto(base);
    await seller.locator('#marketing').waitFor();
    await shot(seller,'01-landing-desktop');
    await seller.locator('[data-onboard]').first().click();
    await seller.locator('#scene-continue').waitFor();
    assert.equal(await seller.locator('.statusbar').isVisible(), true);
    await shot(seller,'02-welcome-presentation');
    await seller.locator('#scene-continue').click();
    for (const [index, value] of [company,'Cotton totes','Tiruppur, India','France'].entries()) {
      const answer = seller.locator('#profile-answer');
      await shot(seller,'03-' + (index + 1) + '-onboarding-question');
      await answer.fill(value); await answer.press('Enter');
    }
    await seller.locator('#profile-review').waitFor();
    await seller.waitForTimeout(560);
    await shot(seller,'04-profile-review');
    await seller.locator('#scene-continue').click();
    assert.equal(await seller.locator('#authform input[name=name]').inputValue(), company);
    assert.ok(await seller.locator('#authform input[name=name]').isHidden());
    await shot(seller,'05-manufacturer-sign-up');
    await seller.locator('[name=email]').filter({ visible:true }).fill(sellerEmail);
    await seller.locator('#authform [name=password]').fill(password);
    await seller.locator('#auth-submit').click();
    await seller.locator('#business-url').waitFor();
    const account = await data(sellerContext,'me');
    assert.equal(account.profile.businessName, company);
    assert.equal(account.profile.city,'Tiruppur');
    assert.ok(await seller.locator('.statusbar').isHidden());
    const link = await seller.locator('#business-url').inputValue();
    await seller.getByRole('button', {name:'Copy link',exact:true}).click();
    await seller.waitForFunction(() => /copied/i.test(document.querySelector('#business-link-feedback').textContent));
    assert.equal(await seller.evaluate(() => navigator.clipboard.readText()), link);
    await seller.getByRole('button', {name:'Share',exact:true}).click();
    await shot(seller,'06-manufacturer-overview');
    await section(seller,'Settings');
    await seller.locator('#billing-tab').click();
    await seller.locator('#plan').waitFor();
    await shot(seller,'07-settings-billing');
    await section(seller,'Ask Deloa');
    await shot(seller,'08-ask-deloa-empty');
    await section(seller,'Enquiries');

    await buyer.goto(link);
    assert.equal(new URL(buyer.url()).searchParams.get('seller'), account.profile.slug);
    await buyer.locator('#public-form').waitFor();
    await shot(buyer,'09-public-enquiry');
    const publicForm = buyer.locator('#public-form');
    const enquiry = {name:'France Buyer · Browser test', email:buyerEmail, company:'Studio Essai', country:'France', product:'Cotton totes', quantity:'50', message:'Bonjour, je souhaite 50 sacs en coton.'};
    for (const [field, value] of Object.entries(enquiry)) await publicForm.locator('[name=' + field + ']').fill(value);
    await publicForm.locator('[name=language]').selectOption('en');
    await publicForm.getByRole('button', {name:'Send enquiry'}).click();
    await buyer.locator('#public-claim').waitFor();
    assert.equal((await buyerContext.request.get(base + '/api/me')).status(), 401);
    await shot(buyer,'10-enquiry-sent');
    await buyer.reload();
    await buyer.locator('#claim-continue').waitFor();
    await seller.locator('#enquiry-inbox').getByRole('button', {name:'View enquiry'}).click({timeout:20000});
    await seller.getByText(enquiry.message,{exact:true}).waitFor({ timeout:20000 });
    await shot(seller,'11-seller-inbox');
    await buyer.locator('#claim-continue').click();
    assert.equal(await buyer.locator('#authform [name=role]').inputValue(), 'buyer');
    assert.equal(await buyer.locator('#authform [name=name]').inputValue(), enquiry.name);
    assert.equal(await buyer.locator('#authform [name=email]').inputValue(), buyerEmail);
    await buyer.locator('#authform [name=password]').fill(password);
    await shot(buyer,'12-buyer-sign-up');
    await buyer.locator('#auth-submit').click();
    await buyer.locator('#deal-enquiry-source').waitFor();
    const orderId = new URL(buyer.url()).searchParams.get('order');
    assert.ok(orderId);
    let order = await data(buyerContext, 'orders/' + orderId);
    assert.equal(order.terms.quantity, 50);
    assert.equal(order.terms.destination, 'France');
    await buyer.getByRole('button', { name:'Use enquiry in composer' }).click();
    assert.equal(await buyer.locator('#message').inputValue(), enquiry.message);
    await shot(buyer,'13-buyer-living-deal');
    await seller.locator('#enquiry-detail').getByRole('button', {name:'Open Living Deal'}).click({timeout:20000});
    await seller.locator('#tab-deal').click();
    for (const [name,value] of Object.entries({unitMinor:'10.00',shippingMinor:'20.00',depositPct:'30',leadDays:'14'})) {
      await seller.locator('#termsform [name=' + name + ']').fill(value);
    }
    await seller.locator('#termsform button').click();
    await seller.locator('#actions button.btn-primary').waitFor();
    await shot(seller,'14-deal-commercial-approval');
    await seller.locator('#actions button.btn-primary').click();
    await buyer.locator('#tab-deal').click();
    await buyer.locator('#actions button.btn-primary').click();
    await buyer.waitForFunction(() => document.querySelector('#pane-deal').dataset.status === 'approved');

    // Exercise the real AI endpoint, whether it returns a proposal or a provider error.
    await section(seller,'Ask Deloa');
    await seller.locator('#ask-deal').selectOption(orderId);
    const phrase = 'The unit price is 10 EUR and shipping is 20 EUR.';
    if (account.ai) {
      await seller.locator('#ask-text').fill(phrase);
      await shot(seller,'15-ask-deloa');
      const request = seller.waitForResponse(response => response.url().endsWith('/message'), {timeout:35000});
      await seller.locator('#ask-form button[type=submit]').click();
      const ai = await request;
      if (!ai.ok()) {
        await seller.waitForFunction(() => document.querySelector('#dashboard-face').dataset.state === 'attention');
        assert.equal(await seller.locator('#ask-text').inputValue(), phrase);
      } else {
        await seller.locator('#ask-messages').getByText(phrase,{exact:true}).first().waitFor();
      }
      console.log('Order AI response HTTP', ai.status());
    } else {
      assert.ok(await seller.locator('#ask-send').isDisabled());
      assert.match(await seller.locator('#ask-status').innerText(), /AI is unavailable/);
    }

    await section(seller,'Payments');
    await seller.locator('#pending-payment-list').getByText('Cotton totes',{exact:true}).waitFor();
    await shot(seller,'16-payments-ready');
    await shot(buyer,'17-checkout-ready');
    assert.equal((await data(sellerContext,'metrics')).payments.verified,0);
    if (process.env.STRIPE_TEST === '1') {
      const checkout = buyer.waitForResponse(response => response.url().endsWith('/checkout'));
      await buyer.locator('#actions button.pay').click();
      const outcome = await checkout;
      assert.equal(outcome.status(),200, (await outcome.json()).error);
      await buyer.waitForURL(url => url.hostname === 'checkout.stripe.com', {timeout:25000});
      await completeStripe(buyer, orderId);
      order = await data(buyerContext,'orders/' + orderId);
      assert.equal(order.status,'paid');
      assert.equal(order.payment.amount,order.quote.deposit);
      await seller.locator('#payment-list').getByText('Verified', {exact:true}).waitFor();
      await seller.locator('#payment-list').getByText(/€156/).waitFor();
      const final = await data(sellerContext,'metrics');
      assert.equal(final.payments.verified,1);
      assert.equal(final.payments.amountMinor,order.payment.amount);
      await shot(seller,'20-seller-verified-deposit');
      console.log('Stripe hosted sandbox Checkout and verified return passed.');
    }
    await seller.getByRole('button', {name:'Open account menu'}).click();
    await seller.locator('#logout').click();
    await seller.locator('#market-signin').click();
    await shot(seller,'21-returning-sign-in');
    await seller.locator('#authform [name=email]').fill(sellerEmail);
    await seller.locator('#authform [name=password]').fill(password);
    await seller.locator('#auth-submit').click();
    await seller.locator('#dashboard-greeting').waitFor();
    assert.match(await seller.locator('#dashboard-greeting').innerText(), /Maison Loom/);

    await mobile.goto(base);
    await mobile.locator('[data-onboard]').first().click();
    assert.ok(await mobile.locator('.statusbar').isHidden());
    await shot(mobile,'22-welcome-mobile');
    await mobile.locator('#navsignin').click();
    await mobile.locator('#authform [name=email]').fill(sellerEmail);
    await mobile.locator('#authform [name=password]').fill(password);
    await mobile.locator('#auth-submit').click();
    await mobile.locator('#dashboard-greeting').waitFor();
    await shot(mobile,'23-overview-mobile');
    for (const name of ['Ask Deloa','Enquiries','Living Deals','Payments','Settings','Overview']) {
      await section(mobile,name);
      assert.ok(await mobile.locator('.scrollport').evaluate(el => el.scrollWidth <= el.clientWidth + 1), name);
    }
    await buyer.goto(link);
    await buyer.locator('#public-form').waitFor();
    await mobileContext.clearCookies();
    await mobile.goto(link);
    await mobile.locator('#public-form').waitFor();
    await mobile.waitForFunction(() => document.querySelector('#public-company').textContent.includes('Maison Loom'));
    await shot(mobile,'24-public-profile-mobile');
    assert.ok(await mobile.locator('.scrollport').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    assert.deepEqual(scriptErrors,[]);
    console.log('Browser journey passed on desktop and mobile.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
