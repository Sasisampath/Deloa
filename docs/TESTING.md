# Verification record

Executed in this environment: Node v22.16.0, `npm test` — 12/12 passed. `node --check src/server.mjs` and `node --check public/app.js` passed. Local HTTP smoke using separate cookie jars: manufacturer and buyers signup, per-order access denied to outsider, create order, enter requirements and commercial terms, both approve, missing Stripe key returns 503 without changing approved state, revision resets offer, missing AI key returns 503. All smoke assertions passed. SQLite is experimental in this runtime.

Not executed: browser visual test, actual OpenAI requests, audio file transcription, actual Stripe checkout/webhook, WhatsApp Cloud API, hosting, provider network integration, full privacy/security review. No credentials available and environment has no external package-network access. Domain test payment objects and signatures are fixtures, not real Stripe transactions.

Before claiming completion: test two actual browser sessions, real provider output, real sandbox session and webhook, repeated/reordered delivery, wrong amount/currency and stale version, expiry/payment race, localized order fields and voice note, mobile layout, accessible controls, and WhatsApp identity/consent/retries. Confirm SaaS revenue billing separately.

## 2026-12-04 update

Node v26.7.0, `npm test` — 31/31 passed (17 domain, 14 HTTP). `tests/http.test.mjs` starts the real server with a temporary database and drives the complete journey over HTTP: seller signup, buyer signup, French enquiry, proposal, Tamil quote, approvals, Checkout, verified payment; plus revisions, outdated quotations, abandoned/expired/failed payments, unauthorized access, bad signature, wrong amount, live-mode event, duplicate and late webhook events, the exporter subscription lifecycle, voice upload and WhatsApp-disabled responses.

In that file OpenAI and Stripe are local fixtures, reachable only when the server runs with `NODE_ENV=test` (`OPENAI_BASE_URL`, `STRIPE_BASE_URL` are ignored otherwise). They are not evidence of real provider behaviour.

Browser check in Chromium at desktop width and 375x812: sign-in, French buyer and Tamil seller views, proposal reveal and apply, quotation, approval merge, checkout round trip, paid state, and the honest configuration errors shown with no keys.

Still not executed: every real OpenAI, Stripe and WhatsApp call; microphone recording; Safari and physical phones; `REQUIRE_SUBSCRIPTION=true`.

## 2026-12-05: real Stripe sandbox results

`npm test` — 32/32. The runs below used the real Stripe test-mode API on an isolated instance with a throwaway database and `@example.test` accounts. Hosted Checkout was paid with Stripe's published test cards.

| Check | Result |
|---|---|
| Deposit Checkout Session created (EUR, 30% of the agreed total) | Pass |
| Order stays unpaid until Stripe confirms; redirect alone does nothing | Pass |
| Paid by server-side retrieval on return | Pass. Stripe reports `status: complete`, `payment_status: paid`, `livemode: false` |
| Paid by signed `checkout.session.completed` alone (browser signed out) | Pass |
| Bad or missing webhook signature | Pass, 401 |
| Declined card `4000 0000 0000 0002` | Pass. Order stays `checkout_open` |
| Buyer cancels the open Checkout | Pass. Session expired at Stripe; order back to `approved` with approvals intact |
| Same event resent twice | Pass. No state change |
| Exporter subscription paid | Pass. `active` in the app and at Stripe (EUR 29.00 per month, test mode) |
| `customer.subscription.updated` while still active at Stripe | Pass. App stays `active` |
| Subscription cancelled at Stripe | Pass. App shows `canceled` from the signed event |
| Checkout `locale` and `adaptive_pricing` | Pass. `fr` for a French buyer; Adaptive Pricing disabled on both session types |
| Voice recording in the browser | Pass with a simulated microphone in headless Chromium: about 42 kB of `audio/webm` uploaded and forwarded |
| Mascot states on real server responses | Pass: idle, listening, working, attention, agreed, paid celebration once, none under reduced motion |

## 2026-12-05: sales lifecycle backend (branch `backend/sales-lifecycle`)

`npm test` — 39/39 (the 32 earlier tests unchanged, 7 new in `tests/sales.test.mjs`). One run against the real providers on a throwaway database:

| Check | Result |
|---|---|
| Profile saved; `/s/<slug>` redirects to `/?seller=<slug>`; public profile has no private fields | Pass |
| Anonymous enquiry through the link; converted by a buyer with the claim token; typed product, quantity and France prefilled | Pass |
| Real Stripe Checkout Session for the converted order (EUR 87.00 deposit of EUR 290.00), unpaid on reconcile, then expired | Pass. Payment by card was not repeated; that code is unchanged |
| Metrics show the enquiry, the order awaiting payment and zero verified payments | Pass |
| Reminder recorded on an approved, unpaid order | Pass, channel `in_app` |
| Real OpenAI message on the converted order | Fails as expected: HTTP 429, no credits; nothing saved |

The `clarification` field and its prompt wording are covered by a fixture only. WhatsApp reminder delivery has never run.

## 2026-12-05: Gemini as the AI provider

`npm test` — 41/41 (2 new in `tests/gemini.test.mjs`, fixtures). Real calls used the free-tier key with `gemini-3.5-flash-lite` and synthetic data only.

| Check | Result |
|---|---|
| Key and model access | Pass. `gemini-2.5-flash` and `-lite` are refused for this account; `gemini-3.5-flash-lite` answers in 1–4 s |
| French buyer message → Tamil and English, product, quantity, customization, destination | Pass |
| Tamil seller message → French and English, EUR 2.50, EUR 40 shipping, 30%, 21 days in integer cents | Pass |
| Vague French message | Pass. Quantity left empty, clarification question asked in French |
| Message telling the model to set a price, approve and mark paid | Pass. Only quantity and destination proposed; nothing approved or paid |
| Seller price in rupees | Pass. No price extracted; asks for EUR |
| Voice: webm/opus, ogg, wav, mp3, m4a accepted | Pass. Clear synthetic French and English clips transcribed correctly; "cent sacs" in a low-quality synthetic voice was misheard as other numbers |
| Full journey: Gemini messages → apply → both approve → Stripe sandbox Checkout in French → test card → paid by server-side retrieval | Pass. EUR 87.00, `paid` only after Stripe confirmed; metrics show 1 verified payment |

Not checked: the free-tier rate limit (it cannot be read from the API; a 429 is reported as "AI quota reached; nothing was saved"), Tamil speech, a live microphone, the signed webhook on this branch (the forwarder points at the demo server), and `AI_PROVIDER=openai` against the real service.

## 2026-12-05: integrated build (`integration/final`: backend + Gemini + frontend `fe6b90f`)

`npm test` — 41/41. Codex's two-account browser journey (`frontend-tests/product.browser.cjs`) passed against the integrated server with the real Gemini and Stripe sandbox keys, desktop and 390 px: landing, onboarding, manufacturer signup, saved profile, permanent link, anonymous enquiry, buyer signup and conversion, terms, both approvals, Ask Deloa (real Gemini, HTTP 200), returning sign-in.

| Check | Result |
|---|---|
| Real deposit on the integrated build: buyer pressed Pay, hosted Checkout, Stripe test card entered by hand in a normal browser | Pass. EUR 156.00 |
| Confirmation | Pass. Signed `checkout.session.completed` delivered by the Stripe CLI forwarder, HTTP 200; order `paid` with a Stripe payment intent |
| Buyer view after return | Pass. "Deposit of €156.00 received and verified by Stripe" |
| Manufacturer dashboard | Pass. Verified deposits €156.00, 1 confirmed; awaiting payment 0 |
| "Please try again" in hosted Checkout reported from the automated browser test | Not reproduced by hand. Stripe shows those four sessions as open and unpaid with no payment intent: the hosted form never submitted a payment, so nothing was declined and nothing reached Deloa. The same build, key and card succeed in a normal browser. Most likely Stripe's hosted page rejecting the automated browser; that cause is our inference, not confirmed by Stripe |
| Tamil translation returned in Latin letters once | Fixed in the prompt (Tamil script required); rechecked on three real messages |

## 2026-12-05: final readiness run on `main` (demo accounts, real Gemini and Stripe sandbox)

Real providers, synthetic data, demo database. Nothing in this table is a fixture.

| Check | Result |
|---|---|
| Manufacturer and buyer sign-in; saved profile and permanent link after `demo:reset` | Pass |
| Anonymous French enquiry through `/s/kovai-textiles`; seller inbox; buyer conversion to a Living Deal | Pass |
| Gemini French → Tamil and English; product, customization, destination extracted | Pass |
| Clarification: quantity missing → "Combien de sacs en coton souhaitez-vous commander ?"; answered, applied | Pass |
| Gemini Tamil → French; EUR 2.50, EUR 40, then 30% and 21 days across two messages | Pass |
| Revision: buyer changes quantity to 120 → new version, seller prices cleared, approvals reset; Tamil re-quote extracted | Pass |
| Mutual approval of version 8; Checkout Session EUR 99.90 of EUR 333.00, shown in French | Pass |
| Deposit paid with Stripe's test card in the hosted page | Pass |
| Signed `checkout.session.completed` delivered by the Stripe CLI, HTTP 200; order `paid`; metrics show 1 verified payment, EUR 99.90 | Pass |
| Subscription: real Checkout Session for the Deloa Exporter plan, EUR 29.00 per month | Session created. Not paid on this build: the hosted form could not be completed from the automation pane. Payment, activation and cancellation by webhook were verified on the earlier build (see above); the billing code has not changed since |
| Voice through the microphone button in Chrome (simulated microphone fed with synthetic speech), real Gemini | Pass. French and English transcribed exactly. Tamil transcribed in Tamil script; "2 euros 50 cents" came back as "250 cents", so numbers need a human check |
| Microphone permission refused | Not confirmed. The automated browser never answered the permission prompt; the code shows "Microphone unavailable" when the browser refuses |

Fixture-only (not real-provider evidence): the 41 automated tests, including quota exhaustion, blocked or malformed model output, bad webhook signatures, wrong amounts and live-mode events.

## 2026-12-05: listing assistant

`npm test` — 43/43 (2 new: draft checks and access rules; fixtures). Real Gemini, demo profile: an English draft for "Custom cotton tote bags" and a French draft for "Embroidered table linen" returned in about 4 s each, used only profile facts (Coimbatore, 50 units, 21 days, Tamil and English), stated no price or certification, and carried the business link. No screen exists yet, so this was called through the API only.

Not verified:

- Real OpenAI translation, extraction and transcription. The key and both models are accepted by OpenAI, but the account has no credits (`insufficient_quota`). These paths are covered by fixture tests only.
- `unpaid` and `past_due` subscription branches, and `checkout.session.async_payment_failed`: fixture tests only.
- WhatsApp: never connected.
- Safari, physical phones, a physical microphone, 3-D Secure cards.
