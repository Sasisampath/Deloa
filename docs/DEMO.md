# Deloa demo runbook — 5 December 2026

Everything is local, on synthetic data, in Stripe test mode. AI runs on the Gemini free tier.

## Start

```bash
npm run demo:reset
```

This stops anything running, wipes the demo database, starts the server and the Stripe webhook forwarder in the background, and creates two accounts:

- **Kovai Textiles** — manufacturer in Coimbatore, Tamil Nadu; Tamil interface; business profile saved, so the permanent link http://localhost:3000/s/kovai-textiles already works
- **Atelier Lyon** — buyer in Lyon; French interface

Logins are in `data/demo-accounts.txt`. Both processes keep running after you close the terminal. After a restart of the laptop, run `npm run demo:up`.

```bash
npm run demo:status
```

Shows whether the server and forwarder are up and makes one tiny Gemini request. `npm run demo:down` stops everything.

To show onboarding and manufacturer signup live instead, start with `npm run demo:fresh` (empty database, no accounts). The sandbox allows one manufacturer, so a second manufacturer signup is refused until the next `demo:fresh`.

## Before you go on (2 minutes, off stage)

1. `npm run demo:reset`, then `npm run demo:status`: all five lines good, "AI (Gemini): READY".
2. Normal window: sign in as Kovai Textiles. The dashboard opens on Overview.
3. Private window: open http://localhost:3000/s/kovai-textiles and leave it on the public profile. Do not sign in yet.
4. Have `4242 4242 4242 4242` on the clipboard.

Use a normal browser. Stripe's hosted Checkout refused an automated browser during testing.

## Live script (about 2 min 45 s)

| Time | Do | Say |
|---|---|---|
| 0:00 | Seller window, Overview | "Deloa is an AI international sales team for small manufacturers. Kovai Textiles in Coimbatore has one permanent business link." |
| 0:15 | Point at the business link; switch to the buyer window showing the public profile | "A buyer in Lyon opens that link. No account needed to ask." |
| 0:25 | Buyer fills the enquiry: name Claire Martin, an email, country France, message "Bonjour, nous cherchons des sacs en coton avec notre logo imprimé pour notre boutique à Lyon." Send | "Capture: the enquiry lands in the manufacturer's inbox as written." |
| 0:45 | Buyer signs in as Atelier Lyon; the enquiry opens as a Living Deal | "Convert: to negotiate, the buyer signs in and the enquiry becomes one shared, versioned agreement." |
| 1:00 | Buyer presses "Use enquiry in composer" and sends it. Translation and proposed terms appear, with the question "Combien de sacs…?" Buyer answers "Nous voulons 100 sacs, livrés en France." and presses apply | "AI understands: Gemini translates French to Tamil, proposes terms and asks for what is missing. It cannot approve anything." |
| 1:30 | Seller window: reads the Tamil; sends "ஒரு பைக்கு 2.50 யூரோ, கப்பல் கட்டணம் 40 யூரோ, 30% முன்பணம், 21 நாட்கள்." and applies | "Prices are taken only when stated in euros. The server calculates in cents: €290 total, €87 deposit." |
| 1:55 | Both press approve | "Humans approve: each side approves this exact version. Any change resets both approvals." |
| 2:10 | Buyer presses pay; Stripe Checkout opens in French; paste the card, any future date, any CVC, a French address; pay | "Stripe executes: hosted Checkout, test mode, exactly the approved amount." |
| 2:30 | Buyer returns to "verified by Stripe"; seller Overview shows the verified deposit | "Stripe verifies: paid appears only after Stripe confirms it by signed webhook. The redirect alone does nothing." |
| 2:45 | Seller: Settings, Exporter plan | "Revenue is a €29 monthly exporter subscription on Stripe Billing. AI understands, humans approve, Stripe executes and verifies." |

Destination must be `France`. For a voice note, press the microphone in the conversation, speak, press again: the transcript lands in the message box for review before sending. Check numbers before you send.

## If the AI quota runs out

Deloa shows "AI quota reached; nothing was saved". Say so, then type the terms into the edit forms under the agreement (buyer: product, quantity, France; seller: €2.50, €40.00, 30%, 21 days) and continue from approval. Never describe typed terms as AI extraction.

## If asked

- **What is real?** Gemini translation, extraction and transcription; Stripe test-mode Checkout, signed webhooks, server-side verification and the subscription.
- **What is not?** WhatsApp is not connected. No real money moves. Market intelligence and marketplace listings are not built. All data is synthetic.
- **How is "paid" decided?** Only from Stripe: a signed `checkout.session.completed` event or the server re-reading the session. Never from the redirect.

## If something breaks

| Symptom | Do this |
|---|---|
| Page does not load | `npm run demo:status`, then `npm run demo:up` |
| Paid state does not appear | Press the check-payment button; the server re-reads the session from Stripe even if the forwarder is down |
| "AI quota reached; nothing was saved" | Wait a minute, or use the edit forms under the agreement |
| "Try again in a minute" | Rate limit (30 writes/min); wait |
| Card declined | Use `4242 4242 4242 4242`; `4000 0000 0000 0002` is the deliberate decline card |
| "Sandbox supports one merchant only" at signup | A manufacturer already exists; sign in as Kovai Textiles, or run `npm run demo:fresh` |
