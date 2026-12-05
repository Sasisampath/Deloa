# Product specification

## Problem
Small manufacturers face friction turning an overseas custom-product enquiry into a paid order: language differences, negotiated requirements, changing quotes, commercial approval and payment coordination. This is the working hypothesis; direct customer validation is still required. The wider export challenges are documented in the earlier research; do not claim translation is the leading cause without evidence.

## Product
Deloa — from conversation to international commerce. Cross-Border track. Buyer and seller exchange messages (web or eligible WhatsApp business channel), OpenAI translates and extracts proposed terms, both review the same living agreement, and Stripe handles a sandbox deposit. Voice notes are optional, not a separate calling product.

## Scope decisions
- One demo manufacturer, one product category, one buyer destination (France), EUR only, explicit shipping and deposit. No FX rate promises, automated tax, customs clearance, escrow, payouts or multi-merchant fund routing.
- Two distinct accounts, persisted order, role-controlled changes, explicit approvals, provider-confirmed payment. French and Tamil message translations; canonical order fields in English in the current starter. Full localized agreement/labels still to build.
- AI is essential to the target experience, not to manual fallback. Manual mode is for local testing only.
- WhatsApp business-order updates and voice input, not a general-purpose AI chatbot. Inbound pairing and status are first slice; proactive localized notifications require policy review and proper templates/consent.
- Merchant deposit is not Deloa revenue. Proposed SaaS model: separate Stripe subscription for exporter access; optional future per-order billing. Do not deduct seller funds without approved architecture. The subscription is implemented and verified in the Stripe sandbox.

## Acceptance
Buyer can sign up, send French enquiry, seller can read Tamil translation, submit approved EUR pricing, buyer can revise quantity, both can accept the current version, buyer can pay through real Stripe sandbox, and both can see verified payment. Show WhatsApp message and voice note only if connected and tested; use no fake screens. Separate SaaS billing demonstration if time allows; required for complete business model claim.
