# Deloa — Good deals. Beyond borders.

**AI understands. Humans approve. Stripe executes and verifies payment.**

## Problem

A small manufacturer who receives an enquiry from an overseas buyer has to cross three gaps before any money arrives. The two sides often do not share a language. The order changes as it is negotiated (quantity, customisation, price, shipping, deposit), usually across chat messages with no single agreed version. And the first payment between strangers in different countries needs a method both trust. Each gap loses orders.

## Problem validation

Desk research only; we have not yet interviewed exporters. Each figure below was read on the primary source.

| What the evidence says | Source |
|---|---|
| MSME-related products were 45.73% of India's exports in 2023-24 (a product-based measure) | Ministry of MSME, Rajya Sabha reply, [PIB, 22 Jul 2024](https://pib.gov.in/PressReleasePage.aspx?PRID=2035073) |
| Exporting MSMEs rose from 52,849 in 2020-21 to 173,350 in 2024-25 (part-year; partly reflects more registrations) | PIB Research Unit, ["The MSME Revolution"](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2024/dec/doc20241223476301.pdf), 23 Dec 2024 |
| Tamil Nadu was India's largest textile and apparel exporting state in each year from 2019-20 to 2023-24: USD 7.17 billion of 35.87 billion in 2023-24, about one fifth by our calculation (provisional data) | Ministry of Textiles, Lok Sabha reply, [PIB, 26 Mar 2025](https://pib.gov.in/PressReleasePage.aspx?PRID=2115276) |
| 42% of EU internet users said they never buy online in a language other than their own; 90% prefer websites in their own language (2011 consumer survey, before modern machine translation) | European Commission, [IP/11/556](https://ec.europa.eu/commission/presscorner/api/files/document/print/en/ip_11_556/IP_11_556_EN.pdf), Flash Eurobarometer 313 |
| About 45% of SME requests for trade finance are rejected, against 20% for multinationals. This concerns bank instruments such as letters of credit, so it supports "securing payment is harder for small exporters" only indirectly | WTO, ["Bridging the Global Trade Finance Gap"](https://financing.desa.un.org/sites/default/files/2025-02/Brief%20Series%20-%20WTO_Trade%20Finance.pdf), UN Financing Policy Brief Series |
| 91% of online adults in India chat with a business weekly (Kantar study as cited by Meta; consumer messaging, not export negotiation) | [Meta Newsroom, 14 May 2026](https://about.fb.com/news/2026/05/introducing-business-ai-on-whatsapp-for-small-businesses-in-india/) |

**What we could not find:** an authoritative figure for orders lost to language, for order terms changing informally over chat, or for buyer trust in a first deposit. Those parts of the problem remain a hypothesis to test with exporters.

## Who it is for

- **Sellers:** small Indian manufacturers and exporters of made-to-order goods, starting with textile products, who quote in their own language.
- **Buyers:** small overseas businesses ordering custom products, starting with buyers in France.

## Solution

Deloa is a shared workspace for one deal.

1. **Conversation.** Each side writes or records a voice note in their own language (English, French or Tamil). OpenAI translates the message and extracts the terms it contains as a proposal.
2. **Living Deal.** Proposals feed one agreement that both sides see. The server calculates totals and the deposit in integer cents. Any change creates a new version and clears earlier approvals.
3. **Mutual approval.** Each side approves a specific version. The AI cannot approve, cannot set prices on a buyer's behalf, and cannot start a payment.
4. **Payment.** The buyer pays the deposit on Stripe's hosted Checkout. The order becomes "paid" only when Stripe confirms it.

## Cross-border use case

A buyer in Lyon asks, in French, for 100 cotton tote bags printed with a logo. The manufacturer in Coimbatore reads it in Tamil and replies with a price per bag, shipping, a 30% deposit and a lead time. Both see the same agreement: €290.00 total, €87.00 deposit. The buyer changes the quantity; approvals reset; the seller re-quotes; both approve version 3. The buyer pays the deposit in euros through Stripe Checkout, shown in French, and both sides see the verified receipt.

## Stripe integration

- **Checkout Sessions** for the deposit: server-set amount, buyer email, billing and France shipping address, goods description, idempotency key.
- **Verification** by signed webhook and by server-side retrieval. A session must match the order, version, attempt, amount, currency and test mode. The redirect is never trusted.
- **Exact amount.** Adaptive Pricing is switched off per session so the buyer pays precisely what both parties approved.
- **Stripe Billing** for Deloa's own revenue: a monthly exporter subscription created through Checkout, with its lifecycle driven by subscription webhooks.
- Verified in the Stripe sandbox: successful, declined and cancelled payments, duplicate events, subscription start and cancellation.

## Revenue model

- **Today (implemented):** a flat exporter subscription, €29 per month in the prototype, billed through Stripe. Buyers pay nothing to Deloa, and the deposit is never touched.
- **Later (not built):** a per-order fee on completed deposits using Stripe Connect, once deposits are routed to many exporters.

## Status and limits

A working local prototype with 32 automated tests. Stripe flows are verified in test mode; no real money can move. Real OpenAI calls are implemented but await API credits for verification. WhatsApp is not connected. One manufacturer, EUR only, France only. Accepting live export payments requires an activated Stripe India account (invite, registered business, IEC, export purpose code). Deloa is independent and not affiliated with Stripe or OpenAI.
