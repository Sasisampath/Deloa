# Hackathon checklist — 5 December 2026

## Before leaving

- [ ] Laptop charged; charger packed
- [ ] Phone hotspot ready (Stripe and OpenAI need internet)
- [ ] `data/demo-accounts.txt` open in a text editor

## On arrival

- [ ] If OpenAI credits are offered: add them to the organisation that owns the key in `.env` (or paste the new key into `OPENAI_API_KEY`, then `npm run demo:down` and `npm run demo:up`)
- [ ] `npm run demo:reset` → "Clean demo ready"
- [ ] `npm run demo:status` → server and forwarder running; note the OpenAI line
- [ ] Open http://localhost:3000 in a normal window (seller) and a private window (buyer); sign both in
- [ ] Footer of the workspace shows "AI key configured" and "Stripe test key configured" (in the account's language)

## Five-minute rehearsal

- [ ] Buyer: new enquiry
- [ ] Send one French message. Translation appears → OpenAI works. "HTTP 429" → no credits; use the edit forms under the agreement in the demo
- [ ] Fill terms, both approve, pay with `4242 4242 4242 4242`
- [ ] Order shows paid on both windows; webhook tab shows `checkout.session.completed` with `[200]`
- [ ] If OpenAI works: record a short voice note and check the transcript lands in the message box

## Once OpenAI credits exist (not yet verified)

- [ ] French → Tamil and Tamil → French translation reads correctly
- [ ] Extracted terms match the message; prices only when stated in EUR
- [ ] Voice note transcription
- [ ] Record the results in `docs/TESTING.md`

## Do not

- Do not claim WhatsApp works; it is not connected
- Do not call manual term entry "AI extraction"
- Do not use `npm start` for the demo; that is your own database
- Do not commit, push or deploy

## WhatsApp: what would be needed (not for tomorrow)

1. Confirmation from Meta or the organisers that an AI-core product is allowed under the WhatsApp Business Solution Terms.
2. A Meta developer account, a Meta Business portfolio and an app with the WhatsApp product added.
3. From that app, for `.env`: `META_GRAPH_VERSION` (e.g. `v21.0`), `META_PHONE_NUMBER_ID` (the test number's ID), `META_ACCESS_TOKEN` (a system-user token with `whatsapp_business_messaging` and `whatsapp_business_management`), `META_APP_SECRET`, and a `META_VERIFY_TOKEN` you choose.
4. Your own phone added as a test recipient of the test number.
5. Your approval to open a public HTTPS tunnel to this laptop, plus `BASE_URL` set to that URL, so Meta can reach `/webhooks/whatsapp`. Webhook field to subscribe: `messages`.
6. Then set `WHATSAPP_ENABLED=true` and test: verification handshake, `LINK <code>`, a text message, a voice note, `STATUS <order id>`.
