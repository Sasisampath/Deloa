# API and state contract for the Deloa frontend

Written 2026-12-04; sales lifecycle section added 2026-12-05. The Deloa frontend in `public/` now implements it (mascot art is the supplied PNG set in `public/mascot/`, crossfaded by `data-state`; `deloa.js` is not used). The session cookie is named `fo_session`. Quotation numbers use the prefix `DL-`. Any change to this file's contents needs agreement from the backend owner first.

## Backend changes made for the redesign

| Change | Why | Effect on existing clients |
|---|---|---|
| `GET /<path>` now serves any file under `public/` whose extension is `.html .js .css .png .webp .jpg .svg .ico .woff2 .webmanifest` | The server previously served only `/`, `/app.js`, `/i18n.js`, `/style.css`; `deloa.js`, mascot PNGs, tokens and a landing page would have returned 404 | None. The four old URLs are unchanged |

No API route, payload, status code or state name changed.

## Rules the frontend must follow

1. **CSP is strict and stays strict**: `default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:`.
   - No inline `<script>`, no inline `<style>`, no `style="..."` attributes, no `on*=` attributes. Setting `element.style.x = ...` from JS is allowed.
   - **`deloa.js` as supplied will not render correctly**: it injects a `<style>` element into its shadow root via `innerHTML`, which `style-src 'self'` blocks. Use a constructable stylesheet (`new CSSStyleSheet()` + `shadowRoot.adoptedStyleSheets`) or a `<link rel="stylesheet" href="/deloa.css">` inside the shadow root.
   - No CDN: fonts (Inter, Noto Sans Tamil), images and scripts must be self-hosted under `public/` (`.woff2` is served). Google Fonts will be blocked.
2. **Static paths**: path segments must start with a letter, digit or `_` and contain only `A-Z a-z 0-9 . _ -`. No dotfiles, max 200 chars. There are no clean URLs: a page other than `/` is `/name.html`.
3. **`/` must remain the application entry** (or must forward the query string to it). Stripe returns to `/?order=<id>&checkout=return` (paid or abandoned deposit: Stripe's cancel URL is `/?order=<id>`) and `/?billing=return` (subscription). WhatsApp status links use `/?order=<id>`. If the landing page takes `/`, it has to detect these parameters and hand over to the app page with them intact.
4. **Every POST needs the `Origin` header equal to `BASE_URL`** (same-origin `fetch` does this). JSON bodies max 100 kB. Auth is the `HttpOnly; SameSite=Strict` cookie `fo_session`; the frontend never sees a token.
5. **Money is integer euro cents** everywhere. Never compute totals or the deposit in the browser; render `order.quote`.
6. **Send `version`** with every `terms`, `apply` and `approve`. `409` means the agreement changed: refetch and show the new version, do not retry silently.

## Routes

All responses are JSON; errors are `{ "error": "<message>" }`.

| Route | Who | Body | Success | Notable errors |
|---|---|---|---|---|
| `POST /api/signup` | anyone | `{email,password(10–128),name,role:'buyer'|'seller',language:'en'|'ta'|'fr'}` | `201 {ok}` + cookie | `409` email taken; `409` a seller already exists (sandbox: one merchant) |
| `POST /api/login` | anyone | `{email,password}` | `200 {ok}` + cookie | `401` |
| `POST /api/logout` | signed in | `{}` | `200 {ok}` | |
| `GET /api/me` | signed in | | see below | `401` |
| `POST /api/orders` | buyer | `{sellerId}` | `201` order | `403` seller |
| `GET /api/orders/:id` | participant | | order view | `404` for anyone else |
| `POST /api/orders/:id/message` | participant | `{text}` (≤4000) | order view with the new message | `503` no AI key; `502`/`504` provider failure (nothing saved); `409` order changed meanwhile or checkout open |
| `POST /api/orders/:id/voice` | participant | raw audio, `Content-Type` one of `audio/webm, ogg, mp4, mpeg, wav` (≤10 MB) | `{text}` — transcript only, never sent as a message | `400` format; `503` no key |
| `POST /api/orders/:id/terms` | participant | `{version, patch}` — buyer: `product, quantity, customization, destination`; seller: `unitMinor, shippingMinor, depositPct, leadDays`. Other keys are ignored | order view | `409` stale version / checkout open; `402` plan required (only when `requireSubscription`) |
| `POST /api/orders/:id/apply` | author of the message | `{version, messageId}` | order view | `409` proposal from an older version or not yours |
| `POST /api/orders/:id/approve` | participant | `{version}` | order view | `400` terms incomplete; `409` stale |
| `POST /api/orders/:id/checkout` | buyer | `{}` | order view, `checkout.url` set | `403` seller; `409` not approved; `503` no Stripe test key |
| `POST /api/orders/:id/reconcile` | participant | `{}` | order view after the server re-reads the Checkout Session from Stripe | `409` no session yet / mismatch |
| `POST /api/orders/:id/expire` | participant | `{}` | order view; an open session is expired at Stripe and the order returns to `approved` | |
| `POST /api/billing/checkout` | seller | `{}` | `{billing}` with `url` | `403` buyer; `409` already active |
| `POST /api/billing/reconcile`, `/expire` | seller | `{}` | `{billing}` | `409` nothing started |
| `POST /api/pair` | signed in | `{}` | `{code}` | `503` while WhatsApp is disabled |
| `POST /webhooks/stripe`, `/webhooks/whatsapp` | provider only | signed | | never call from the browser |

Rate limits: 30 writes/min per user, 10 logins and 8 signups/min per address → `429`.

### `GET /api/me`

```
{ user: {id,name,role,language,email,phoneLinked},
  orders: [order view],
  ai: bool,                  // the selected AI provider (Gemini or OpenAI) has a key
  stripe: bool,              // a sk_test_/rk_test_ key is present (live keys are refused)
  wa: bool,                  // WhatsApp enabled
  sellers: [{id,name}],
  plan: {amount,currency,interval},
  requireSubscription: bool,
  billing: null (buyer) | {status:'none'|'checkout_creating'|'checkout_open'|'active'|'canceled', url, sessionId, subscriptionId} }
```

`ai`, `stripe` and `wa` say a credential is configured, not that the provider was reached. Do not render them as "live" or "verified"; keep a visible test-mode label wherever Stripe appears.

### Order view

```
{ id, buyerId, sellerId,
  version,                   // bumps when terms change; approvals and quote belong to exactly one version
  revision,                  // bumps on every change; use it to detect "something happened"
  status: 'draft'|'approved'|'checkout_creating'|'checkout_open'|'paid',
  terms: {product,quantity,customization,destination,unitMinor,shippingMinor,depositPct,leadDays,currency:'eur'},
  approvals: {buyer: version|null, seller: version|null},
  quote: null | {number,version,goods,shipping,total,deposit,balance,currency,complete},
  parties: {buyer:{name,language}, seller:{name,language}},
  messages: [{id,role,original,translations:{en,ta,fr},proposal:{...own-role fields only},version,appliedVersion?,at}],
  history: [{version,terms,approvals}],
  checkout: null | {attempt,version,total,deposit,currency,id,url},   // url is null for the seller
  payment: null | {sessionId,paymentIntent,amount,currency},          // set only with status 'paid'
  lastFailure?: {sessionId,version} }                                  // a delayed payment method failed
```

Facts the UI may rely on: a buyer edit clears the seller's four commercial fields; any term change resets both approvals and `status` to `draft`; terms cannot change while `checkout_creating`/`checkout_open` (expire first); `paid` is terminal. A proposal is applicable only while `message.version === order.version`.

## Mascot state binding (BRAND.md state contract)

Derive the state from these sources only. Priority top to bottom.

| `<deloa-mascot state>` | Real source |
|---|---|
| `listening` | `MediaRecorder.state === 'recording'` |
| `working` | A `fetch` to `/message` or `/voice` is in flight (set on send, cleared in `finally`) |
| `attention` | The last request returned a non-2xx; or `order.lastFailure?.version === order.version` while not `paid`; or a refetch shows `version` increased past an approval this user had given |
| `paid` | `order.status === 'paid'` **in a server response**. Never from `?checkout=return`, a timer or local state |
| `ready` | `order.status` is `approved`, `checkout_creating` or `checkout_open` |
| `review` | `status === 'draft'` and either an unapplied proposal exists for the current version or `quote?.complete` and this user's approval is not the current version |
| `idle` | otherwise |

On `?checkout=return` the page must call `POST /api/orders/:id/reconcile` and render whatever status comes back; an abandoned or unpaid Checkout comes back `checkout_open`. Same for `?billing=return` → `POST /api/billing/reconcile`. Play the paid animation once, on the observed transition into `paid`, not on every load of an already-paid order. No oversized mascot on the payment step; amount, currency, version and who has approved stay as text outside the character.

## Sales lifecycle additions (branch `backend/sales-lifecycle`, 2026-12-05)

Everything below is additive. No existing route, payload, status code or state name changed, so the current frontend keeps working unmodified.

### Who owns what

| Area | Owner | Branch |
|---|---|---|
| `public/**` (pages, styles, scripts, mascot, i18n) | Codex | Codex's own branch from `1ad8075` |
| `src/**`, `tests/**`, `scripts/**`, `docs/API_CONTRACT.md` | Backend (Claude) | `backend/sales-lifecycle` from `1ad8075` |

This branch touches no file under `public/`, so the two branches merge without conflicts. After merging, run `npm test` (39 tests).

### New routes

| Route | Who | Body | Success | Notable errors |
|---|---|---|---|---|
| `POST /api/profile` | seller | `{businessName (2–80), description?, city?, region?, country?, products?: string[] (≤12), languages?: ('en'|'fr'|'ta')[], minOrder?: int|null, leadDays?: int|null}`. Send the whole profile each time; omitted fields become empty | `200 {profile, enquiryLink}` | `403` buyer; `400` invalid |
| `GET /s/:slug` | anyone | | `302` to `/?seller=<slug>`, or to `/` if unknown | |
| `GET /api/public/sellers/:slug` | anyone, no sign-in | | `200 {seller: {slug, businessName, description, city, region, country, products, languages, minOrder, leadDays}}` | `404` |
| `POST /api/public/sellers/:slug/enquiries` | anyone, no sign-in | `{name, email, language, message (≤2000), company?, country?, product?, quantity?: int}`. A signed-in buyer may omit `name` and `email` | `201 {id, status:'new', claimToken, seller:{slug, businessName}}` | `400` invalid; `404`; `429` |
| `GET /api/enquiries` | signed in | | `200 {enquiries: [enquiry]}`, newest first. Seller: enquiries sent to them. Buyer: enquiries tied to their account | |
| `POST /api/enquiries/:id/convert` | buyer | `{claimToken}`; `{}` if the enquiry was sent while signed in | `201` order view; `200` with the same order if this buyer already converted it | `403` seller; `404` wrong or missing token, or claimed by someone else; `409` archived |
| `POST /api/enquiries/:id/archive` | seller | `{}` | `200 {enquiry}` | `404` not theirs; `409` not open |
| `GET /api/metrics` | seller | | see below | `403` buyer |
| `POST /api/orders/:id/remind` | seller | `{}` | order view with `reminders` | `409` not approved-and-unpaid, or three already sent; `429` one per day |

Limits: 6 enquiries/min and 60 public requests/min per address; 500 open enquiries per manufacturer.

```
enquiry: { id, sellerId, buyerId|null, name, email, company, country, language, message, product, quantity|null,
           status: 'new'|'converted'|'archived', source: 'link', orderId|null, at, convertedAt?, archivedAt? }

GET /api/metrics:
{ enquiries: {total, new, converted, archived},
  orders:    {total, fromEnquiries, draft, approved, awaitingPayment, paid},
  payments:  {verified, amountMinor, currency:'eur'},   // only orders Stripe confirmed as paid
  generatedAt }
```

### Additions to existing responses

- `GET /api/me`: `profile` (seller: the saved profile or `null`; buyer: `null`), `enquiryLink` (seller with a profile: `<BASE_URL>/s/<slug>`, else `null`), and `slug` on each entry of `sellers` (`null` until a profile exists).
- Order view: `missing: {buyer: [...], seller: [...]}` lists the term fields each side still has to supply (customization is optional and never listed); `enquiry?: {id, message, language, at}` on orders opened from an enquiry; `reminders?: [{id, at, version, channel: 'in_app'|'whatsapp'}]`.
- Message: `clarification: string|null`, one short question the model asks the sender when a term is missing or ambiguous. Show it as a question to that sender. It is never a value and cannot be applied.

### The enquiry journey for the frontend

1. The manufacturer saves a profile and shares `enquiryLink`. The slug is issued once and never changes, even if the business is renamed.
2. A visitor lands on `/?seller=<slug>`. Fetch `GET /api/public/sellers/<slug>` and show the profile and an enquiry form. No account is needed to send it.
3. On `201`, keep `{id, claimToken}` in `sessionStorage`. The token is shown once and is the only proof of ownership for an enquiry sent without an account; the server stores only its hash.
4. Ask the visitor to sign up or sign in as a buyer, then call `convert`. The response is a normal order view: continue in the existing workspace. The typed `product`, `quantity` and (only if `country` is exactly `France`) `destination` are already in `terms`, so the order starts at `version` 2 when any of them was given.
5. The enquiry text is on `order.enquiry.message`, untranslated: the public form makes no AI call. To translate it and extract terms, prefill the message box with it and let the buyer send it through `POST /api/orders/:id/message` as usual.

Do not show: a count or amount not taken from `/api/metrics`; a reminder as "sent on WhatsApp" unless its `channel` is `whatsapp`; market recommendations, buyer leads or marketplace publishing, none of which exist in the backend.

## Listing assistant (added 2026-12-05, on `main`)

One new route. Nothing else changed.

| Route | Who | Body | Success | Notable errors |
|---|---|---|---|---|
| `POST /api/listing` | seller | `{product?, language?}`. `product` must be one of `profile.products` exactly (default: the first). `language` is `'en'` (default), `'fr'` or `'ta'` | `200 {listing, notice}` in 3–5 s | `403` buyer; `409` no saved profile, or the profile has no products; `400` product not in the profile, or bad language; `503` no AI key; `502` AI failure, quota reached, or the draft made an unsupported claim (show the message, offer retry); `429` more than 6 a minute |

```
listing: { product, language,
  title,                       // ≤ 120 chars
  description,                 // plain text, about 60–110 words
  channels: [{name, reason}],  // 1–6 kinds of channel to consider; suggestions, not connected integrations
  enquiryCopy,                 // plain text; already contains the manufacturer's permanent link
  wholesale: { minimumOrderUnits|null, leadTimeDays|null, madeIn, languages: ['ta','en',…], pricing: 'on request' },  // from the saved profile, not from the model
  link,                        // same as enquiryLink in /api/me
  generatedAt }
notice: string                 // show it next to the draft
```

Frontend rules:

- Offer the product choice from `me.profile.products`. With no profile or no products, send the manufacturer to Settings instead of calling the route.
- Show the result as a draft with a copy button per block (title, description, wholesale facts, enquiry copy). The manufacturer publishes it by hand.
- Nothing is stored: a new call gives a new draft. Keep the last draft in page state if it should survive navigation.
- Do not show channel suggestions as "connected", "published" or "recommended markets". Deloa publishes nothing and has no marketplace integration. Do not add demand figures, buyer counts or prices around the draft.
- Label `wholesale.pricing` as "Price on request"; a price exists only inside a Living Deal.

## Not available to the frontend

- WhatsApp: disabled; `wa` is `false` and `/api/pair` returns `503`. Do not show a WhatsApp entry point as working.
- No server push: the other party's changes appear on refetch (`GET /api/orders/:id`). Polling at a modest interval is acceptable; compare `revision`.
- No password reset, email verification, subscription cancel/invoices UI, or multi-seller support.
