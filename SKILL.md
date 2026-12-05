---
name: deloa
description: Build or extend Deloa, a multilingual cross-border custom order and Stripe sandbox payment workflow. Use for product UX, order versioning, OpenAI extraction, WhatsApp commerce messaging, and payment verification.
---
# Deloa build skill

## Workflow
1. Read AGENTS.md and docs/PRODUCT.md. Read the integration document relevant to the task.
2. Inspect current code and tests. Work on the smallest vertical slice; keep the original architecture unless a justified migration is agreed.
3. Implement and run local tests. Validate provider behavior with test credentials only; never fake a successful result.
4. Update BUILD_PLAN and TESTING with what actually passed, what is pending, and how to reproduce it.

## Non-negotiable rules
- A conversation yields proposed terms, not authorization. Buyer controls requirements, seller controls commercial terms. Both approve an identical version.
- Server computes EUR amounts in integer cents. Any changed material term clears approvals. Buyer changes invalidate seller offer. Active checkout prevents edits until expired/reconciled. Paid order immutable.
- Stripe sandbox only; no live keys; no card data in app or chat; match provider mode, amount, currency, version and session attempt. Signed webhooks or authenticated server retrieval are payment authority.
- WhatsApp is opt-in, scoped order communication, disabled until Meta account/policy eligibility is confirmed. Never use unofficial WhatsApp Web automation. Do not expose checkout to another user. No unsolicited messages outside approved rules.
- Voice is optional input; review transcript and proposed terms. AI never sets unapproved price, taxes, shipping or legal status.
- Public code: check license, pin reference revision, retain notices. Do not copy Meta restricted-license code into the MIT project.
- Demo must show actual signup, real AI output and actual Stripe sandbox payment; do not call the local-only path end-to-end payment.

## References (progressive disclosure)
Product: docs/PRODUCT.md. Architecture: docs/ARCHITECTURE.md. UI: docs/UX.md. Providers: docs/AI.md, docs/STRIPE.md, docs/WHATSAPP.md. Security: docs/SECURITY.md. Source register: docs/SOURCES.md. Plan and validation: docs/BUILD_PLAN.md, docs/TESTING.md, docs/DEMO.md.
