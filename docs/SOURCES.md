# Public references and reuse register
Checked via web search/open on 2026-12-03. No upstream files copied or cloned; original implementation uses HTTP API contracts. Before copying upstream code, inspect license at exact commit, pin commit, retain copyright and notices, and record changed files. Public visibility is not the same as permission to reuse. Do not use proprietary UI assets or competitor code.

| Source | What to reuse / learn | License / decision |
|---|---|---|
| https://github.com/openai/openai-responses-starter-app | Responses API starter, streaming/UI patterns | MIT per repo; optional reference |
| https://github.com/openai/openai-realtime-agents | Voice session patterns if live voice becomes justified | MIT verified license; defer |
| https://github.com/stripe-samples/checkout-one-time-payments | Hosted Checkout and webhook flow | MIT; reference only |
| https://github.com/stripe-samples/checkout-single-subscription | Separate SaaS billing | MIT per repo; next slice |
| https://github.com/stripe/ai/tree/main/skills/stripe-best-practices | Upstream integration skill and references | Read current license before vendoring; link only |
| https://github.com/fbsamples/whatsapp-api-examples | Meta webhook setup and messaging patterns | Meta Platform Policy license, NOT treated as MIT; documentation reference only |
| https://github.com/vercel/next.js/tree/canary/examples/with-supabase | Migration to Next.js/Supabase auth | Inspect license and pin before use; defer |

Official technical docs:
- https://developers.openai.com/api/docs/guides/structured-outputs
- https://developers.openai.com/api/docs/guides/speech-to-text
- https://docs.stripe.com/api/checkout/sessions/create
- https://docs.stripe.com/checkout/fulfillment
- https://docs.stripe.com/api/checkout/sessions/expire
- https://docs.stripe.com/webhooks/signature
- https://docs.stripe.com/india-accept-international-payments
- https://developers.facebook.com/documentation/business-messaging/whatsapp/overview
- https://www.whatsapp.com/legal/business-solution-terms/
- https://supabase.com/docs/guides/auth/server-side/creating-a-client

Competitor study candidates from prior discussion (not independently product-tested): Exportflow https://exportflow.tech/ ; Quotable AI https://stripe.partners/directory/quotable-ai ; OrderInChat https://orderinchat.com/ . Study flows and capabilities rather than copying. Proposed differentiator is a shared versioned multilingual agreement that becomes payable only on mutual approval, not a novelty claim.

Bundled third-party files (added 2026-12-04): Motion 14.14.0 browser build (MIT, `public/vendor/motion.js`, licence in `public/vendor/MOTION-LICENSE.md`) and the Inter typeface (SIL Open Font License, `public/fonts/`). Everything else is original code.
