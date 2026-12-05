# Deloa — what is built and what is next

Status on 5 December 2026. "Verified" means run against the real provider in test mode with synthetic data; evidence is in [TESTING.md](TESTING.md).

## Implemented

| Feature | Status |
|---|---|
| Marketing landing page, conversational onboarding, sign-up and sign-in | Working; browser-tested on desktop and at 390 px |
| Manufacturer business profile and permanent enquiry link (`/s/<slug>`) | Working; verified end to end |
| Public enquiry without an account; enquiry inbox | Working; verified end to end |
| Enquiry to Living Deal: versioned terms, revisions reset approvals, server-calculated totals in integer cents | Working; verified end to end |
| Translation between French, Tamil and English | Verified with real Gemini calls |
| Extraction of product, quantity, customization, destination, price, shipping, deposit and lead time as proposals | Verified with real Gemini calls; every value is checked on the server |
| Clarification questions for missing terms | Verified with real Gemini calls |
| Voice notes: browser recording, Gemini transcription into the message box | Verified with synthetic French, English and Tamil speech through a simulated microphone |
| Mutual approval of one exact version | Working; verified end to end |
| Deposit by Stripe hosted Checkout, confirmed by signed webhook or server-side retrieval | Verified in the Stripe sandbox |
| Manufacturer dashboard with metrics from stored enquiries, orders and Stripe-verified payments | Working; verified after a real sandbox payment |
| Exporter subscription on Stripe Billing | Verified in the Stripe sandbox on the earlier build; on the final build the Checkout session was created but not paid again |
| Payment reminders (once a day, three per order) | Recorded in the app; backend only |
| Listing assistant: product title, description, wholesale facts, channel suggestions and enquiry copy with the business link, for manual publishing | Backend verified with real Gemini calls; no screen yet |

## Present in code, not working

| Feature | Why |
|---|---|
| WhatsApp Cloud API adapter | No Meta credentials; never connected; switched off |
| OpenAI as an alternative AI provider | No API credits; fixture tests only |

## Roadmap (not built)

1. **Discover:** sourced market intelligence and export market recommendations.
2. **Distribute:** publishing listings to marketplaces. Today Deloa only drafts the copy; the manufacturer publishes it by hand.
3. **WhatsApp:** enquiries, replies and template payment reminders, once Meta eligibility and credentials exist.
4. **Many manufacturers:** Stripe Connect to route deposits to each exporter, with a per-order fee.
5. **Production basics:** email verification, password reset, subscription self-service through the Stripe Customer Portal, tax and customs handling.

## Pricing

- **Implemented today:** a flat exporter subscription (EUR 29 per month in the prototype) on Stripe Billing.
- **Proposed after reviewer feedback, not built:** free business profiles and storefront links, with prepaid AI credits for commercial tasks such as listing drafts, translation and term extraction. No credit balance, top-up or metering exists in the code.

Deloa does not scrape buyers or generate leads, and does not claim to.
