const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const http = require('node:http');
const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

async function openNav(page) {
  const menu = page.getByRole('button', {name:'Toggle workspace navigation'});
  if (await menu.isVisible()) {
    await page.locator('#dashboard-sidebar-menu:not(.collapsing)').waitFor({state:'attached'});
    if (await menu.getAttribute('aria-expanded') !== 'true') await menu.click();
    await page.locator('#dashboard-sidebar-menu.show').waitFor();
  }
}
async function selectSection(page, name) {
  await openNav(page);
  await page.locator('#dashboard-nav [data-section=' + name + ']').click();
}

(async () => {
  const dir = await fs.mkdtemp(path.join(tmpdir(), 'deloa-agent-'));
  const probe = http.createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const url = 'http://127.0.0.1:' + port;
  const server = spawn(process.execPath, ['src/server.mjs'], {
    cwd: process.env.DELOA_SERVER_DIR || path.resolve(__dirname, '..'),
    env: { PATH: process.env.PATH, PORT: String(port), BASE_URL: url, DB_PATH: path.join(dir, 'test.sqlite') },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  let browser;
  try {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (server.exitCode !== null) throw new Error('Local test server exited');
      if (await fetch(url).then(r => r.ok, () => false)) break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    browser = await chromium.launch({channel:'chrome', headless:true, args:['--use-fake-device-for-media-stream']});
    const context = await browser.newContext({viewport:{width:1280,height:900}});
    const p = await context.newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('console', m => { if (/Content Security Policy|violates the following/i.test(m.text())) errors.push(m.text()); });
    await p.goto(url + '/?welcome=1');
    await p.locator('#scene-continue').waitFor();
    await p.waitForTimeout(500);
    const frames = await p.evaluate(() => new Promise(resolve => {
      let last, spans=[]; function frame(now) { if(last) spans.push(now-last);last=now; if(spans.length===150) resolve(spans.sort((a,b)=>a-b));else requestAnimationFrame(frame); } requestAnimationFrame(frame);
    }));
    console.log('Desktop animation frame interval median / p95 (ms)', frames[75], frames[142]);
    for (const [width, height] of [[320,568], [375,667], [667,375], [820,620]]) {
      await p.setViewportSize({width,height});
      const layout = await p.evaluate(() => {
        const frame = document.querySelector('.scrollport');
        const title = document.querySelector('.scene-center').getBoundingClientRect();
        const brand = document.querySelector('#welcome-brand').getBoundingClientRect();
        return { overflow: frame.scrollWidth - frame.clientWidth, gap: brand.top - title.bottom };
      });
      assert.ok(layout.overflow < 2 && layout.gap >= 0, 'Welcome layout at ' + width + ' × ' + height + ': ' + JSON.stringify(layout));
    }
    await p.setViewportSize({width:390,height:844});
    await p.selectOption('#scene-language', 'fr');
    assert.equal(await p.locator('#scene-title').innerText(), 'Bonjour !');
    await p.selectOption('#scene-language', 'en');
    await p.locator('#scene-continue').click();
    await p.locator('#answer-submit').click();
    assert.equal(await p.locator('#welcome-face').getAttribute('data-state'),'attention');
    assert.ok(await p.locator('#profile-suggestions').isHidden());
    await p.locator('#profile-answer').fill('Loom Studio');
    await p.locator('#profile-answer').press('Enter');
    await p.reload(); await p.locator('#scene-continue').click();
    assert.equal(await p.locator('#scene-title').innerText(),'What do you make?');
    await p.getByRole('button',{name:'Textiles & garments',exact:true}).click();
    assert.equal(await p.locator('#profile-answer').inputValue(),'Textiles & garments');
    assert.equal(await p.locator('#scene-title').innerText(),'What do you make?');
    for (const v of ['Linen tablecloths','Karur, India','France and Belgium']) {
      await p.locator('#profile-answer').fill(v); await p.locator('#profile-answer').press('Enter');
    }
    await p.getByRole('button',{name:'Edit',exact:true}).click();
    await p.locator('#profile-fields').getByRole('button',{name:'Products',exact:true}).click();
    await p.locator('#profile-answer').fill('Handwoven linen'); await p.locator('#profile-answer').press('Enter');
    await p.locator('#profile-review').waitFor();
    assert.ok(await p.locator('#welcome-face').isHidden());
    assert.ok(await p.locator('.agent-mesh').isHidden());
    assert.equal(await p.locator('#scene-continue').innerText(),'Get started');
    await p.locator('#scene-continue').click();
    assert.equal(await p.locator('#authform input[name=name]').inputValue(),'Loom Studio');
    assert.equal(await p.locator('#authform input[name=role]').inputValue(),'seller');
    const unique = Date.now(), pw='local-test-passphrase';
    await p.locator('#authform input[name=email]').fill('loom'+unique+'@example.test');
    await p.locator('#authform input[name=password]').fill(pw); await p.locator('#authform button.primary').click();
    await p.locator('#workspace').waitFor();
    if (process.env.DELOA_SERVER_DIR) {
      const profile = (await (await context.request.get(url + '/api/me')).json()).profile;
      assert.equal(profile.businessName, 'Loom Studio');
      assert.equal(profile.city, 'Karur');
      assert.equal(profile.country, 'India');
      assert.deepEqual(profile.products, ['Handwoven linen']);
    }
    await selectSection(p, 'settings');
    await p.locator('#profile-open').click();
    await p.waitForTimeout(2700);
    assert.match(await p.locator('#profile-review').innerText(),/Handwoven linen/);
    await p.locator('#scene-continue').click();
    await p.locator('#workspace').waitFor();
    await p.reload(); await selectSection(p, 'settings');
    await p.locator('#profile-open').click();
    assert.match(await p.locator('#profile-review').innerText(), /Handwoven linen/);
    await p.locator('#scene-continue').click();
    const buyer = await browser.newContext({viewport:{width:1280,height:900}});
    await buyer.grantPermissions(['microphone'], { origin: url });
    const b = await buyer.newPage();
    b.on('pageerror', e => errors.push(e.message));
    const accountResponse = await buyer.request.post(url + '/api/signup', {
      headers:{ Origin:url },
      data:{ name:'Buyer', email:'buyer'+unique+'@example.test', password:pw, role:'buyer', language:'en' }
    });
    assert.equal(accountResponse.status(),201);
    await b.goto(url);
    await selectSection(b, 'deals');
    await b.locator('#newdeal button').click(); await b.locator('#composer').waitFor();
    await b.locator('#record').click();
    await b.waitForFunction(() => document.querySelector('#mascot').dataset.state === 'listening');
    const voiceResult = b.waitForResponse(r => r.url().endsWith('/voice'));
    await b.locator('#record').click();
    assert.equal((await voiceResult).status(), 503);
    await b.waitForFunction(() => !document.body.classList.contains('busy'));
    await b.locator('#message').fill('I would like 20 tablecloths.');
    // Hold the real response at the browser boundary to observe the in-flight state.
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await b.route('**/api/orders/*/message', async route => {
      const response = await route.fetch();
      await gate;
      await route.fulfill({response});
    });
    await b.locator('#send').click();
    try {
      await b.waitForFunction(() => document.querySelector('#mascot').dataset.state === 'working');
    } finally { release(); }
    await b.waitForFunction(()=>document.querySelector('#mascot').dataset.state==='attention');
    assert.match(await b.locator('#notice').innerText(),/AI|configured|unavailable/i);
    assert.equal(await b.locator('#messages .chat-bubble').count(),0);
    assert.equal(await b.locator('#message').inputValue(),'I would like 20 tablecloths.');
    await b.locator('#tab-deal').click(); await b.locator('#pane-deal').waitFor();
    await b.waitForTimeout(500);
    await b.reload(); await b.locator('#tab-deal').click();
    assert.equal(await b.locator('#pane-deal').getAttribute('data-status'),'draft');
    assert.ok(await b.locator('#pane-talk').isHidden());
    const locked = await b.evaluate(()=>{const s=document.querySelector('.scrollport');return s.scrollWidth-s.clientWidth});
    assert.ok(locked <=1, 'workspace horizontal overflow '+locked);
    await b.locator('#termsform [name=product]').fill('Linen tablecloths');
    await b.locator('#termsform [name=quantity]').fill('20');
    await b.selectOption('#termsform [name=destination]', 'France');
    await b.locator('#termsform button').click();
    await selectSection(p, 'deals');
    await p.locator('#tab-deal').waitFor();
    await p.locator('#tab-deal').click();
    await p.locator('#termsform [name=unitMinor]').fill('12');
    await p.locator('#termsform [name=shippingMinor]').fill('10');
    await p.locator('#termsform [name=depositPct]').fill('30');
    await p.locator('#termsform [name=leadDays]').fill('15');
    await p.locator('#termsform button').click();
    await p.waitForFunction(() => document.querySelector('#mascot').dataset.state === 'reviewing');
    await p.locator('#actions button.btn-primary').click();
    await p.waitForFunction(() => document.querySelector('#mascot').dataset.state === 'idle');
    await b.locator('#actions button.btn-primary').click();
    for (const page of [p, b]) {
      await page.waitForFunction(() => document.querySelector('#mascot').dataset.state === 'agreed');
      assert.equal(await page.locator('#pane-deal').getAttribute('data-status'), 'approved');
      assert.equal(await page.locator('#status [data-receipt=verified]').count(), 0);
    }
    await openNav(p);
    await p.getByRole('button', {name:'Open account menu'}).click();
    await p.locator('#logout').click(); await p.locator('[data-onboard]').first().click();
    const cq = await p.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,frame:getComputedStyle(document.querySelector('.statusbar')).display}));
    assert.equal(cq.frame,'none');assert.equal(cq.width,cq.viewport);
    await p.emulateMedia({reducedMotion:'reduce'}); await p.goto(url + '/?welcome=1'); await p.locator('#landing').waitFor();
    for (const [selector,pseudo] of [['#welcome-face svg',null],['#welcome-face .face-eye:first-child',null],['.agent-mesh','::before']]) {
      assert.equal(await p.locator(selector).evaluate((el,pseudo)=>getComputedStyle(el,pseudo).animationName,pseudo),'none');
    }
    assert.deepEqual(errors,[]);console.log('Passed welcome, draft resume, validation, review/edit, signup, account scoping, all six face states, agreement reveal, real missing-AI error, mobile layout and reduced motion.');
  } finally {
    await browser?.close();
    if (server.exitCode === null && server.signalCode === null) {
      const stopped = once(server, 'exit');
      server.kill();
      await stopped;
    }
    await fs.rm(dir, { recursive: true, force: true });
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
