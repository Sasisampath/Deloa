# Execution plan — evidence, not a percentage claim

| Milestone | Status |
|---|---|
| Product/architecture/skill/reference docs | Written |
| Local app shell, signup, login, participant authorization | Implemented; automated HTTP tests pass |
| Order persistence, role-specific terms, versioned approvals, server-computed quotation | Implemented; domain and HTTP tests pass |
| Living Deal UI (EN/FR/TA), state-driven motion, mobile layout | Rebuilt; checked in Chromium desktop and 375px. Safari/real phones and native-language review pending |
| OpenAI translation, structured extraction, audio adapter, in-browser recording | Implemented; tested against local fixtures only. Real API verification pending (key accepted, no credits) |
| Stripe Checkout, expiry, failed payment, webhook verification, return reconciliation | Implemented and verified in the real Stripe sandbox (see `docs/TESTING.md`) |
| WhatsApp signed webhook, pairing, voice and status | Initial adapter; disabled pending eligibility and external verification |
| Localized interface and labels | Done (EN/FR/TA). Order content stays canonical English |
| Proactive WhatsApp updates | Pending |
| Deloa exporter subscription (separate Stripe Checkout, subscription mode) | Implemented and verified in the real Stripe sandbox, including update and cancellation events |
| Hosted HTTPS deployment, browser two-device and full provider integration | Pending |

## Critical path (in order)
1. Open Stripe sandbox / API keys and OpenAI API access. Use .env locally, no secrets in chat. Run `npm test`.
2. Start app; sign up manufacturer and buyer separately. Run actual French/Tamil AI messages, review exact values. Test voice file. Fix model/account errors immediately.
3. Connect Stripe CLI and sandbox, create real Checkout, verify paid event and Dashboard. Test quantity change and expiry. Add separate exporter subscription Checkout if supported; demo both flows distinctly.
4. Improve agreement localization, clear deposit/total/shipping terms, approval choreography and mobile accessibility. Keep all animation driven by actual server state.
5. Meta account/terms eligibility check and test-number webhook setup; connect only if approved. Implement durable dedup/outbox, templates and localized confirmations. Test inbound status and buyer-only payment URL. If not possible, mark integration pending.
6. Deploy to HTTPS persistent storage (not ephemeral serverless SQLite), lock merchant enrollment, protect demo access, verify webhook endpoints, browser tests and rehearsal. Optional migrate to Supabase/Next.js after vertical slice.
7. Record actual test evidence and backup video; no mocked payment. Do not claim 50% of entire project objectively completed: external integration and UX validation are critical unverified tasks. This package is a substantial runnable first-phase foundation.

Current status and test results are in `docs/TESTING.md`.

## Frontend integration branch · 2026-12-05

The frontend at `frontend/agent-experience` connects the approved onboarding to the sales lifecycle API at `8c9900b`. The product flow covers profile saving, the full-width manufacturer workspace, public buyer enquiries, conversion after authentication, and the existing agreement and payment path. See the [frontend handoff](AGENT_FRONTEND_HANDOFF.md) for ownership, validation and remaining provider dependencies.
