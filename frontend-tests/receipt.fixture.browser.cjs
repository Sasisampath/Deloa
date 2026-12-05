const { createServer } = require('node:http');
const { createHmac } = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { tmpdir } = require('node:os');
const path = require('node:path');
const fs = require('node:fs/promises');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

let base;
const secret = 'whsec_local_ui_fixture_only';
let session;
const stripe = createServer(async (request, response) => {
  const reply = (status, json) => { response.writeHead(status, {'content-type':'application/json'}); response.end(JSON.stringify(json)); };
  if (request.method === 'POST' && request.url === '/v1/checkout/sessions') {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const fields = new URLSearchParams(Buffer.concat(chunks).toString());
    const metadata = Object.fromEntries(['order_id','version','attempt'].map(key => [key,fields.get('metadata[' + key + ']')]));
    session = {
      id:'cs_test_local_ui', object:'checkout.session', livemode:false, mode:'payment', status:'open', payment_status:'unpaid', currency:'eur',
      amount_total:Number(fields.get('line_items[0][price_data][unit_amount]')), metadata, payment_intent:null,
      url:base + '/__local_checkout_fixture'
    };
    return reply(200,session);
  }
  if (request.url === '/v1/checkout/sessions/' + session?.id) return reply(200,session);
  reply(404,{error:{message:'Unknown local fixture route'}});
});

(async()=>{
  assert.ok(process.env.DELOA_SERVER_DIR, 'Point DELOA_SERVER_DIR to the integrated sales-lifecycle checkout');
  const probe = createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe,'listening');
  const port = probe.address().port;
  base = 'http://127.0.0.1:' + port;
  await new Promise(resolve => probe.close(resolve));
  stripe.listen(0,'127.0.0.1');
  await once(stripe,'listening');
  const directory=await fs.mkdtemp(path.join(tmpdir(),'deloa-receipt-'));
  const environment = {
    PATH:process.env.PATH, NODE_ENV:'test', PORT:String(port), BASE_URL:base, DB_PATH:path.join(directory,'data.sqlite'),
    STRIPE_SECRET_KEY:'sk_test_local_ui_fixture', STRIPE_BASE_URL:'http://127.0.0.1:'+stripe.address().port,
    STRIPE_WEBHOOK_SECRET:secret
  };
  const app = spawn(process.execPath,['src/server.mjs'],{
    cwd:process.env.DELOA_SERVER_DIR,env:environment,stdio:'inherit'
  });
  let browser;
  try {
    for (let i=0;i<50;i++) {
      if (await fetch(base).then(r=>r.ok,()=>false)) break;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    browser=await chromium.launch({channel:'chrome',headless:true});
    const seller=await browser.newContext({viewport:{width:1280,height:980}});
    const buyer=await browser.newContext({viewport:{width:1280,height:980}});
    async function post(actor,route,payload) {
      const reply=await actor.request.post(base+'/api/'+route,{headers:{Origin:base},data:payload});
      assert.ok(reply.ok(), route + ' HTTP ' + reply.status());
      return reply.json();
    }
    for (const [actor,role] of [[seller,'seller'],[buyer,'buyer']]) {
      await post(actor,'signup',{email:role+'@example.test',name:role,password:'isolated-fixture-123',role,language:'en'});
    }
    await post(seller,'profile',{businessName:'Receipt Test Studio',products:['Cotton totes']});
    const me=await (await buyer.request.get(base+'/api/me')).json();
    const order=await post(buyer,'orders',{sellerId:me.sellers[0].id});
    const route='orders/'+order.id;
    const a=await post(buyer,route+'/terms',{version:order.version,patch:{product:'Cotton totes',destination:'France',quantity:50}});
    const b=await post(seller,route+'/terms',{version:a.version,patch:{unitMinor:1000,shippingMinor:2000,depositPct:30,leadDays:14}});
    await post(seller,route+'/approve',{version:b.version});
    await post(buyer,route+'/approve',{version:b.version});

    const sellerPage=await seller.newPage(), buyerPage=await buyer.newPage();
    await sellerPage.goto(base);
    await sellerPage.locator('#dashboard-nav [data-section=payments]').click();
    await buyerPage.route(base+'/__local_checkout_fixture',route=>route.fulfill({status:200,body:'Local provider test only'}));
    await buyerPage.goto(base+'/?order='+order.id);
    await buyerPage.locator('#actions .pay').click();
    await buyerPage.waitForURL(base+'/__local_checkout_fixture');
    assert.equal(session.amount_total,15600);
    // Even the return URL cannot make an open session paid.
    await buyerPage.goto(base+'/?order='+order.id+'&checkout=return');
    await buyerPage.waitForFunction(()=>document.querySelector('#pane-deal').dataset.status==='checkout_open');
    assert.equal(await buyerPage.locator('#status .stamp').count(),0);
    assert.equal((await (await seller.request.get(base+'/api/metrics')).json()).payments.verified,0);

    session={...session,status:'complete',payment_status:'paid',payment_intent:'pi_test_local_ui'};
    const event=JSON.stringify({id:'evt_test_local_ui',type:'checkout.session.completed',data:{object:session}});
    const timestamp=Math.floor(Date.now()/1000);
    const signature=createHmac('sha256',secret).update(timestamp+'.'+event).digest('hex');
    const webhook=await fetch(base+'/webhooks/stripe',{
      method:'POST',headers:{'content-type':'application/json','stripe-signature':'t='+timestamp+',v1='+signature},body:event
    });
    assert.equal(webhook.status,200);
    await buyerPage.locator('#status .stamp').waitFor();
    await sellerPage.locator('#payment-list').getByText(/paid.*156/i).waitFor();
    const metrics=await (await seller.request.get(base+'/api/metrics')).json();
    assert.deepEqual(metrics.payments,{verified:1,amountMinor:15600,currency:'eur'});
    console.log('Signed local Stripe fixture: unpaid return stayed unpaid. Verified receipt and seller metrics appeared after the signed webhook.');
  } finally {
    if(browser) await browser.close();
    if (app.exitCode === null && app.signalCode === null) {
      const closed=once(app,'exit');
      app.kill(); await closed;
    }
    stripe.close(); await fs.rm(directory,{force:true,recursive:true});
  }
})().catch(error=>{console.error(error.message);process.exitCode=1;});
