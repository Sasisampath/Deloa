# Stripe integration and audit

Audited 5 December 2026 against Stripe's `stripe-best-practices` agent skill ([github.com/stripe/ai](https://github.com/stripe/ai)), the Sessions 2026 announcements, the roadmap and current docs. Test mode only: the server rejects any key that is not `sk_test_` or `rk_test_`.

## What the integration does

| Flow | How |
|---|---|
| Buyer deposit | Hosted Checkout Session, `mode=payment`, inline EUR price from the approved agreement, France shipping address, billing address required, idempotency key per attempt |
| Exporter subscription | Hosted Checkout Session, `mode=subscription`, monthly EUR price from server configuration |
| Confirmation | Signed webhook, or authenticated retrieval of the session when the user returns. The redirect itself is never trusted |
| Matching | A session is accepted only if order, version, attempt, session id, amount, currency and `livemode=false` all match |
| Webhook events handled | `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `customer.subscription.updated`, `customer.subscription.deleted` |

The app calls only three Stripe endpoints: create, retrieve and expire a Checkout Session.

## Audit

| # | Area | Finding | Action |
|---|---|---|---|
| 1 | Checkout best practices | Uses Checkout Sessions as Stripe recommends; no Charges, Tokens or Sources. `payment_method_types` is not sent, so payment methods are managed in the Dashboard. Fulfilment comes from events, not the success page | None needed |
| 1 | Exact amount | Adaptive Pricing was on by default. It can show the buyer a converted amount with a 2–4% fee, which is not what both parties approved and would fail our amount check | **Fixed:** `adaptive_pricing[enabled]=false` on both sessions |
| 2 | Subscription lifecycle | Only cancellation was handled. A subscription that Stripe moved to `unpaid` or `incomplete_expired` stayed active in the app | **Fixed:** `customer.subscription.updated` ends access for `canceled`, `unpaid`, `incomplete_expired`. `past_due` keeps access while Stripe retries, as Stripe's docs describe |
| 3 | Webhooks | Raw body, HMAC-SHA256, 5-minute tolerance, constant-time compare. Processed event ids are stored, so duplicates are harmless. Unhandled types return 200 | None needed |
| 3 | Idempotency | Every create and expire call carries an idempotency key derived from the stored attempt | None needed |
| 4 | Indian exporters | The sandbox account is an India account (`country: IN`, INR settlement). The session already collects what Stripe requires for exported goods: customer name, billing address, shipping address and a goods description | See "Going live from India" |
| 5 | Human approval | The model only proposes. Each party applies its own proposal and approves a numbered version. Checkout can be created only by the buyer and only when both approvals match the current version. Terms lock while a session is open | None needed |
| 6 | Localisation | Checkout followed the browser language, so a French buyer on an English browser saw English | **Fixed:** `locale` is `fr` or `en` from the user's language. Tamil is not a Checkout locale, so it stays `auto` |
| 6 | Branding | The subscription showed the old project name | **Fixed:** now "Deloa Exporter plan". Logo and colours are not set on the account; set them in Dashboard → Settings → Branding |
| 7 | API keys | Keys live only in `.env` (git-ignored, mode 600), are never sent to the browser, and provider error text is redacted before it reaches a client | Recommended: replace the secret key with a restricted test key limited to Checkout Sessions: Write |
| 8 | Adaptive Pricing | See below | Kept off by design |

All fixes were verified on real sandbox sessions and events. Results are in `docs/TESTING.md`.

### Adaptive Pricing eligibility

- Stripe's docs say Adaptive Pricing supports Indian businesses only if they accept international payments. It was reported as enabled on this sandbox account's sessions before the fix.
- Whether the live account qualifies cannot be read from a sandbox. It depends on the account being activated for exports.
- Stripe requires prices to be in a settlement currency. An India account settles in INR and Deloa prices in EUR, so it probably would not apply to these sessions anyway. This is our reading of the docs, not something Stripe confirmed.
- Deloa keeps it off regardless: the deposit must equal the approved amount in the approved currency.

### Going live from India

These are account requirements, not code, from Stripe's "Accept international payments from India" guide:

1. Stripe India is invite-only; request an invite.
2. A registered Indian business, not an individual.
3. A valid Importer Exporter Code (IEC) for physical goods.
4. The export option selected during onboarding, and a transaction purpose code (P0102 or P0103 for goods).
5. International cards require 3-D Secure; Checkout handles it. Payouts are in INR.

Deloa does not verify any of this and makes no compliance claim.

## Not done, and why

| Item | Reason |
|---|---|
| Pin `Stripe-Version` | The account default is already the latest version (`2026-11-18.endive`). Pin before any production use |
| `integration_identifier` on session create | Recommended by the skill for recent API versions; left out to avoid an untested parameter before the demo |
| `invoice.paid`, `invoice.payment_failed` | Access is driven by subscription status instead; add them when customer notifications exist |
| Customer Portal | No cancel or invoice screen yet; the Portal is the recommended way to add it |
| Disputes, refunds, early fraud warnings | Production concerns; no handlers yet |
| Stripe Tax | No tax is calculated or collected |
| Webhook IP allow-listing | Not applicable to a local CLI forwarder |

## Future Stripe capabilities

From Sessions 2026 and the roadmap. None of these is used or needed today.

| Capability | Why it could matter | Status given by Stripe |
|---|---|---|
| Shared Payment Tokens | An agent could start a payment with the buyer's chosen method without seeing credentials, after the human approval Deloa already requires | Launched; Europe in public preview, Q4 2026 |
| Approval rules and agent-tagged API keys | Stripe-side enforcement of "humans approve" for sensitive actions | Shown in the developer keynote; availability not stated |
| Agentic Commerce Suite | Let buying agents discover an exporter's catalogue | Launched; platform version in preview |
| Checkout studio and embedded Checkout form | Branded or in-conversation payment step | Preview |
| Adaptive Pricing for subscriptions | Show the exporter plan in INR | Launched |
| Customer Portal, payment plans | Self-service billing; staged balance payments | Portal available; payment plans in preview |
| Connect | Route deposits to many exporters and take a platform fee | Available; needs a marketplace design and compliance review |
| Stablecoin and local-currency payouts | Faster or cheaper settlement to exporters | Preview; India availability not stated |

## Test steps

Create an agreement, approve from both accounts, pay with `4242 4242 4242 4242`, confirm the session in the Dashboard and the paid state in both views. Then: resend the event (`stripe events resend <id>`), send a bad signature, use the decline card `4000 0000 0000 0002`, and close an unpaid session before revising terms.
