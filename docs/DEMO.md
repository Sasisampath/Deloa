# Deloa demo runbook — 5 December 2026

Everything is local and in Stripe test mode. Use the demo database, not your own.

## Start

```bash
npm run demo:reset
```

This stops anything running, wipes the demo database, starts the server and the Stripe webhook forwarder in the background, and creates the two accounts:

- **Kovai Textiles** — manufacturer in Coimbatore, Tamil Nadu; Tamil interface
- **Atelier Lyon** — buyer in Lyon; French interface

Logins are in `data/demo-accounts.txt`.

To show the full journey from the landing page (onboarding → manufacturer signup → profile → business link → buyer enquiry → Living Deal → deposit), start with `npm run demo:fresh` instead: it gives an empty database with no accounts. The sandbox allows one manufacturer, so a second manufacturer signup is refused until the next `demo:fresh`. Both processes keep running after you close the terminal. They stop on a restart of the laptop; then run `npm run demo:up`.

```bash
npm run demo:status
```

Shows whether the server and forwarder are up, and makes one tiny request to the AI provider (Gemini) to tell you whether it answers. `npm run demo:down` stops everything.

Open http://localhost:3000 in two windows: seller in a normal window, buyer in a private window.

## Before you go on (2 minutes, off stage)

1. Seller signed in (normal window), buyer signed in (private window), side by side.
2. Buyer presses "Nouvelle demande à Kovai Textiles" so an empty deal is open in both windows.
3. Run `npm run demo:status`. "AI (Gemini): READY" → script A. "QUOTA REACHED" or anything else → script B.
4. Have `4242 4242 4242 4242` on the clipboard.

## Live script A — AI working (2 min 45 s)

| Time | Do | Say |
|---|---|---|
| 0:00 | Landing page hero | "A manufacturer in Coimbatore and a buyer in Lyon don't share a language, a contract or a payment method. Deloa gives them all three in one conversation." |
| 0:15 | Buyer sends: "Bonjour, je voudrais 100 sacs en coton avec notre logo, livrés en France." | "The buyer writes in French." |
| 0:30 | Seller window: Tamil translation and proposed terms appear. Buyer presses apply | "AI understands: it translates and proposes terms. It cannot approve anything." |
| 0:50 | Seller sends: "€2.50 per bag, €40 shipping, 30% deposit, 21 days." Seller applies | "Prices are only taken when stated. Totals are calculated by the server in cents: €290, deposit €87." |
| 1:15 | Both press approve; the seals merge | "Humans approve: each side approves this exact version. Any change resets both approvals." |
| 1:35 | Buyer presses pay; Stripe Checkout opens in French; paste the card, pay | "Stripe executes: hosted Checkout, test mode, the exact amount both approved." |
| 2:10 | Back in Deloa: paid state and celebration; point at seller window | "Stripe verifies: this turned paid only when Stripe confirmed it by signed webhook. The redirect alone does nothing." |
| 2:30 | Seller: Exporter plan panel | "Revenue is a €29 monthly exporter subscription on Stripe Billing, separate from the buyer's deposit." |
| 2:45 | Stop | "AI understands. Humans approve. Stripe executes and verifies." |

## Live script B — AI quota reached or offline (2 min 30 s)

Before going on, also fill the terms through the edit forms (buyer: Custom cotton tote bags, 100, logo, France; seller: €2.50, €40.00, 30%, 21 days) so the agreement is complete and unapproved.

| Time | Do | Say |
|---|---|---|
| 0:00 | Landing page hero | Same opening |
| 0:15 | Buyer sends the French message; Deloa shows the provider error | "The free AI quota is used up right now, and Deloa says so. It never fakes a translation. I'll show the rest live." |
| 0:35 | Point at the completed agreement | "These terms were typed in by each side. Totals are calculated by the server in cents: €290, deposit €87." |
| 0:55 | Buyer changes quantity to 120 in the edit form | "Any change creates a new version, clears the seller's prices and resets approvals." Seller re-enters prices |
| 1:20 | Both approve; pay; return | Same lines as script A from 1:15 |
| 2:30 | Stop | Same close |

Destination must be `France` exactly. Voice notes are transcribed by Gemini into the message box for review; speak clearly and check numbers before sending.

## If asked

- **What is real?** Stripe test-mode Checkout, signed webhooks, server-side verification, subscription. Translation, extraction and transcription are real Gemini calls (free tier, synthetic data).
- **What is not?** WhatsApp is not connected. No real money moves. Landing-page figures are illustrative.
- **How is "paid" decided?** Only from Stripe: a signed `checkout.session.completed` event or the server re-reading the session. Never from the redirect.

## If something breaks

| Symptom | Do this |
|---|---|
| Page does not load | `npm run demo:status`, then `npm run demo:up` |
| Paid state does not appear | Press "Vérifier le paiement" (Check payment status); the server re-reads the session from Stripe even if the webhook tab is down |
| "AI quota reached; nothing was saved" | The free Gemini quota is used up for the moment; wait a minute, or use the edit forms under the agreement |
| "Try again in a minute" | Rate limit (30 writes/min); wait |
| Card declined | Use `4242 4242 4242 4242`; `4000 0000 0000 0002` is the deliberate decline card |
