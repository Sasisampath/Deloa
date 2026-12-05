# Deloa — Your AI international sales team

**AI understands. Humans approve. Stripe executes and verifies payment.**

## Problem

A small manufacturer with an overseas enquiry must cross three gaps before money arrives: no shared language, terms that shift across chat messages, and a first payment between strangers.

## Evidence

Desk research only; no exporter interviews yet.

- MSME-related products were 45.73% of India's exports in 2023-24, a product-based measure ([Ministry of MSME, PIB](https://pib.gov.in/PressReleasePage.aspx?PRID=2035073)).
- Tamil Nadu was India's largest textile and apparel exporting state: USD 7.17 billion of 35.87 billion in 2023-24, provisional ([Ministry of Textiles, PIB](https://pib.gov.in/PressReleasePage.aspx?PRID=2115276)).
- 42% of EU internet users said they never buy online in a foreign language, in a 2011 consumer survey ([European Commission](https://ec.europa.eu/commission/presscorner/api/files/document/print/en/ip_11_556/IP_11_556_EN.pdf)).

We found no authoritative figure for orders lost to language or to informal terms. That part is a hypothesis.

## Who it is for

Small Indian makers of made-to-order goods, starting with Tamil Nadu textiles, and small overseas buyers, starting in France.

## Solution

Two jobs: get customers and close customers. Closing is built end to end; getting customers starts with a link and a listing draft.

- **Get customers.** Each manufacturer has a business profile and a permanent enquiry link. A Gemini listing assistant drafts a product title, description and enquiry copy from that profile, for the manufacturer to publish by hand. It never states prices, certifications or demand. Enquiries arrive in one inbox.
- **Convert.** An enquiry opens a Living Deal. Google Gemini translates English, French and Tamil and proposes terms. The server calculates totals in integer cents. Any change creates a new version and clears approvals. The AI cannot approve, set a price or start a payment.
- **Collect.** The buyer pays the deposit on Stripe's hosted Checkout. The order is paid only when Stripe confirms it.
- **Not built.** Market guidance and marketplace publishing. Deloa does not scrape buyers.

## Cross-border use case

A buyer in Lyon opens a Coimbatore manufacturer's link and asks, in French, for 100 printed cotton tote bags. The manufacturer replies in Tamil with price, shipping, a 30% deposit and lead time. Both approve the same version: €290.00 total, €87.00 deposit, paid in euros through Checkout shown in French.

## Stripe integration

- **Checkout Sessions** with a server-set amount and idempotency keys. Adaptive Pricing is off, so the buyer pays exactly what both approved.
- **Verification** by signed webhook and server-side retrieval, matching order, version, attempt, amount, currency and test mode. The redirect is never trusted.
- **Stripe Billing** for the exporter subscription.
- Verified in the sandbox: successful, declined and cancelled payments, duplicate events, subscription start and cancellation.

## Revenue model

Implemented: a flat exporter subscription, €29 per month in the prototype, on Stripe Billing. Proposed after reviewer feedback, not built: free profiles and storefront links with prepaid AI credits for commercial tasks.

## Status and limits

A local prototype with 43 automated tests, in Stripe test mode only. Translation, extraction and voice transcription run on the Gemini free tier, with synthetic data only. WhatsApp is not connected. One manufacturer, EUR only, France only. Live export payments need an activated Stripe India account. Deloa is independent of Stripe and Google.
