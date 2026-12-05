# Deloa — Your AI international sales team

**AI understands. Humans approve. Stripe executes and verifies payment.**

Discover → Distribute → Capture → Convert → Collect. Today Deloa captures an overseas enquiry through a manufacturer's own link, turns the buyer–seller conversation into a versioned order that both sides approve, then collects the deposit through Stripe Checkout and marks it paid only when Stripe confirms it. The reference case is a French buyer ordering custom cotton bags from a Tamil-speaking manufacturer in India.

Cross-Border track · Stripe × The Product Folks hackathon · December 2026

![Deloa landing page](docs/screenshots/20-landing-hero-1440.png)

## What works

| Capability | Status |
|---|---|
| Buyer and seller accounts, roles, English / French / Tamil interface | Working |
| Living agreement: versioned terms, server-calculated totals in integer cents, approvals tied to one version | Working, 43 automated tests |
| Manufacturer business profile and shareable enquiry link (`/s/<slug>`); enquiries convert into a living agreement | Backend working and tested; the screens are in progress |
| Dashboard metrics from stored enquiries, orders and Stripe-verified payments | Backend working and tested |
| Payment reminders (once a day, three per order) | Recorded in the app. WhatsApp delivery is not connected |
| Market intelligence, export market recommendations, marketplace publishing | Not built. No buyer scraping and no marketplace publishing |
| Listing assistant: Gemini drafts a product title, description, enquiry copy with the business link and channel suggestions from the saved profile, for manual publishing | Backend verified with real Gemini calls (English and French). Drafts stating a price or an unlisted certification are refused. No screen yet; nothing is published automatically |
| Deposit through Stripe hosted Checkout (test mode) | Verified against the real Stripe sandbox |
| Payment confirmation by signed webhook and by server-side retrieval | Verified against the real Stripe sandbox |
| Declined card, cancelled Checkout, duplicate webhook events | Verified against the real Stripe sandbox |
| Exporter subscription (Deloa's own revenue) and its cancellation | Verified against the real Stripe sandbox |
| Translation and term extraction (Google Gemini, structured output checked on the server) | Verified with real Gemini calls: French ↔ Tamil, product, quantity, price terms, clarification questions |
| Voice notes (browser recording, Gemini transcription) | Verified with real Gemini calls: synthetic French, English and Tamil speech through the microphone button with a simulated microphone. Not yet tried with a physical microphone |
| OpenAI as an alternative provider (`AI_PROVIDER=openai`) | Implemented; fixture tests only, never run for real |
| WhatsApp Cloud API adapter | Code present, disabled, never connected. Do not treat as working |

No real money can move: the server refuses any Stripe key that is not a test key. Evidence for each row is in [docs/TESTING.md](docs/TESTING.md).

## Run it

Requires Node.js 22.13 or later. There is nothing to install: no dependencies, no build step.

```sh
cp .env.example .env     # then fill in the keys below
npm test                 # 43 tests, no network or keys needed
npm start                # http://localhost:3000
```

| Variable | Needed for | Notes |
|---|---|---|
| `AI_PROVIDER` | Choosing the AI provider | `gemini` or `openai` (default `openai` if unset) |
| `GEMINI_API_KEY` | Translation, extraction, voice | Free-tier key from Google AI Studio. Without a key, terms can still be typed into the edit forms |
| `GEMINI_MODEL` | Optional | Default `gemini-3.5-flash-lite` |
| `OPENAI_API_KEY` | Only with `AI_PROVIDER=openai` | |
| `STRIPE_SECRET_KEY` | Checkout and subscription | Must start with `sk_test_` or `rk_test_`; a restricted test key with Checkout Sessions write access is enough |
| `STRIPE_WEBHOOK_SECRET` | Signed webhooks | Printed by `stripe listen --print-secret` |
| `REQUIRE_SUBSCRIPTION` | Optional | `true` makes the exporter subscribe before quoting |

For webhooks, install the [Stripe CLI](https://docs.stripe.com/stripe-cli) and run `npm run webhooks` in a second terminal. Without it, payment is still confirmed when the buyer returns from Checkout, because the server re-reads the session from Stripe.

Create the manufacturer account first (the sandbox supports one merchant), then the buyer in a private window. Pay with Stripe's test card `4242 4242 4242 4242`.

`npm run demo:reset` prepares a clean demo on a separate database with a French buyer and a Tamil Nadu manufacturer, and runs the server and webhook forwarder in the background. `npm run demo:status` reports what is running and whether the AI provider answers. See [docs/DEMO.md](docs/DEMO.md).

## How it is built

```
Browser (HTML, CSS, JS; no framework, strict CSP)
   │  same-origin JSON, HttpOnly session cookie
Node HTTP server (src/server.mjs) ── SQLite (node:sqlite)
   ├─ src/domain.mjs      order state machine, quotation, approvals, payment matching
   └─ src/providers.mjs   AI provider adapter (Gemini, OpenAI), Stripe, WhatsApp calls and signature checks
```

- **Money** is integer euro cents, calculated only on the server.
- **AI output is a proposal.** It can never approve, set a price for the buyer, or start a payment. Each side applies its own proposal and approves a specific version.
- **Any change to terms** creates a new version and clears both approvals.
- **Paid** is set only from a Stripe session that matches the order, version, attempt, amount, currency and test mode.

What is built and what is next: [docs/FEATURES.md](docs/FEATURES.md). More: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/API_CONTRACT.md](docs/API_CONTRACT.md), [docs/STRIPE.md](docs/STRIPE.md), [docs/SECURITY.md](docs/SECURITY.md), [docs/ONE_PAGER.md](docs/ONE_PAGER.md).

## Limits

The demo uses Gemini's free tier, where Google may use prompts to improve its products. Use synthetic data only; do not send confidential commercial terms.


This is a hackathon prototype, not a production service. It supports one manufacturer, EUR only and France as the destination. There is no email verification, password reset, tax or customs calculation, escrow, payout routing, or subscription self-service. Accepting real export payments from India needs an activated Stripe India account and the items listed in [docs/STRIPE.md](docs/STRIPE.md).

## Licence and credits

Original code is released under the [MIT licence](LICENSE). Bundled third-party files keep their own licences: Motion (MIT, `public/vendor/MOTION-LICENSE.md`), Inter (SIL OFL, `public/fonts/OFL.txt`) the onboarding portraits (Pexels licence, `public/agent/portraits/SOURCES.md`), the marketing site adapted from the 8B Linea landing page template (MIT, `public/linea/LICENSE`; photo and font credits in `docs/LINEA_CREDITS.md`) and the Tabler dashboard styles and icons (MIT, `public/tabler/LICENSE` and `public/tabler/ICONS-LICENSE`). AI features use the Google Gemini API; payments use Stripe. The Stripe wordmark is Stripe's trademark, used to state that payments are powered by Stripe. Deloa is an independent project and is not affiliated with or endorsed by Stripe, Google or OpenAI.
