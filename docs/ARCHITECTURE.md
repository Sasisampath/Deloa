# End-to-end architecture

```mermaid
flowchart TD
  B[Buyer web / French] --> API[Deloa Node HTTP API]
  S[Seller web / Tamil] --> API
  WA[WhatsApp Cloud API] -->|signed webhook| W[Channel adapter]
  W --> API
  API --> AI[AI adapter: Gemini generateContent, or OpenAI Responses]
  AI -->|schema-validated proposal| API
  API --> D[(SQLite: users, sessions, orders, events)]
  API -->|authorized checkout request| ST[Stripe Checkout sandbox]
  ST -->|signed event| API
  D -->|polling| B
  D -->|polling| S
  API -->|inbound reply / status| WA
```

## Runtime decision
Node 22 built-in HTTP, SQLite and browser ES modules; no npm install required. This replaces the earlier proposed Next.js/Supabase foundation for the first local slice, because dependency installation is unavailable in this environment and the deadline is close. Keep domain/provider modules portable to Next.js route handlers and Postgres later. SQLite stores a transactional state document in a single row; suitable only for a small single-instance prototype, not multi-instance/serverless production. Host with persistent disk if deploying, or migrate first. Browser polls every 2.5s; no realtime WebSocket required for initial demo.

## Data
- User: ID, name, email, role, language, salted password hash, optional paired phone. Sessions: hashed random token, expiry. No card or live credentials stored.
- Order: buyer ID, seller ID, version, revision, terms (product, quantity, customization, destination, price cents, shipping cents, deposit %, lead days, currency), approvals keyed by version, messages with translations/proposals, history, checkout attempt, verified payment reference.
- Version changes on material edits. Revision changes on messages/state changes. Use atomic DB transactions. Both approvals must equal version. Store provider event IDs for replay handling.

## State machine
```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> approved: both approve exact version
  approved --> draft: material edit resets approvals
  approved --> checkout_creating: authorized buyer
  checkout_creating --> checkout_open: attach provider session
  checkout_creating --> paid: verified provider event
  checkout_open --> paid: verified paid status
  checkout_open --> approved: verified expired session
  checkout_creating --> approved: verified expired session
  paid --> [*]
```
Checkout creation persists a unique attempt before external request and uses Stripe idempotency. Retry same attempt if interrupted. Do not reopen terms until provider confirms expiry; payment may win race. If paid after an unexpected state, reconcile in Stripe, never silently ignore a paid mismatch. Current design locks changes until checkout is expired; automatic expiry on message change is a possible enhancement, not current behavior.

## API surface
| Method and path | Purpose |
|---|---|
| POST /api/signup, /api/login, /api/logout | Cookie sessions |
| GET /api/me | Account and permitted orders |
| POST /api/orders | Buyer creates order for demo seller |
| GET /api/orders/:id | Participant-only read |
| POST /api/orders/:id/message | Real AI translation and proposed patch |
| POST /api/orders/:id/voice | Raw audio transcription, no automatic apply |
| POST /api/orders/:id/apply | Apply own current-version proposal |
| POST /api/orders/:id/terms | Manual patch, role-limited |
| POST /api/orders/:id/approve | Explicit current-version approval |
| POST /api/orders/:id/checkout | Buyer only, server-calculated deposit |
| POST /api/orders/:id/reconcile, /expire | Server-side Stripe status/expiry |
| POST /api/billing/checkout, /reconcile, /expire | Manufacturer only: Deloa exporter subscription (Stripe Checkout, subscription mode) |
| POST /webhooks/stripe | Signed events: session completed, async succeeded/failed, expired, subscription updated/deleted |
| POST /api/pair | Time-limited WhatsApp pairing code |
| GET/POST /webhooks/whatsapp | Meta verification and signed inbound messages |

## Remaining architecture
Normalize tables and authorization (Supabase/Postgres RLS), email verification/password recovery, owner-controlled merchant enrollment, durable inbound event deduplication and queue/outbox, notification templates, separate billing, monitoring, privacy controls and audit export. Production requires external provider account approval and legal review.

## Additions (2026-12-04)
- Order views carry a server-computed `quote` (goods, shipping, total, deposit, balance, number per version) and party names. Nothing is computed in the browser except display formatting.
- `checkout.session.async_payment_failed` returns the order to `approved` with `lastFailure`; it never produces `paid`.
- Billing lives on the manufacturer's user record: `none -> checkout_creating -> checkout_open -> active -> canceled`. Sessions are matched on mode, test mode, `kind=saas_subscription`, user, attempt, amount and currency. It shares no state with order deposits.
- Returning from Stripe (`?checkout=return`, `?billing=return`) triggers an authenticated server-side retrieval; the URL itself is never trusted.
- Provider base URLs can be redirected to local fixtures only under `NODE_ENV=test`.

## Additions (2026-12-05)
- Both Checkout Sessions set `locale` from the user's language (`en`, `fr`; otherwise `auto`) and `adaptive_pricing[enabled]=false`, so the charged amount and currency always equal the approved agreement.
- `customer.subscription.updated` ends the exporter plan when Stripe reports `canceled`, `unpaid` or `incomplete_expired`; `past_due` keeps it active while Stripe retries.
- `npm run demo` runs the same server on `data/demo.sqlite`; `npm run webhooks` forwards the handled Stripe events through the Stripe CLI. See `docs/STRIPE.md` for the integration audit.
