# WhatsApp Cloud API integration

Policy gate: Meta's Business Solution Terms restrict AI providers where AI is the primary functionality made available, with certain region exceptions. Deloa is AI-core, so a commerce-only purpose does NOT guarantee eligibility. Confirm the exact business use case with Meta/organizers; do not enable for unapproved use. Web remains the core product regardless. No unofficial WhatsApp Web client, no scraping, no cold messages.

## Included adapter (untested externally)
- Default WHATSAPP_ENABLED=false. Create an authorized Meta business test app, add test recipient numbers, configure exact Graph version, phone number ID, token, app secret and verification token. Use public HTTPS endpoint with persistent runtime; set BASE_URL accordingly. Register callback /webhooks/whatsapp, verify GET challenge, subscribe to messages. Signed POST validates X-Hub-Signature-256 over raw body and correct phone ID.
- Signed-in user generates a short-lived single-use pairing code, sends `LINK <code>` from their WhatsApp account. Do not infer identity from a supplied phone number alone.
- Send `ORDER <order UUID> <message>`; if exactly one editable order, plain message or voice note is allowed. Audio download checks approved HTTPS host, size and MIME; OpenAI transcribes then extracts proposal. Review exact terms through authenticated web link. Send `STATUS <order UUID>` to receive latest status and, for buyer only, existing checkout URL. This is inbound-triggered; no unsolicited pushes.
- Current basic event tracking is insufficient for concurrent deliveries and crash/retry atomicity. Implement durable unique message ID, transactionally persist inbound message and queue outbound reply, retries, status/error logs, dedupe and retention. Meta media hosts/format need actual verification; adjust allowlist using official docs, never blindly fetch arbitrary URL. Add unlink/consent, opt-out, localized messages and templates; check service window rules before proactive messaging. Do not claim automated confirmations until built and tested.

If Meta test setup or terms prohibit use, disable adapter and demonstrate web text/voice plus Stripe, clearly disclose WhatsApp not active. Do not misrepresent a simulated phone screenshot as real integration.

## Status on 5 December 2026: blocked on credentials

No Meta credentials have been provided, so nothing in this file has run against WhatsApp. `WHATSAPP_ENABLED` stays `false`, `/api/me` reports `wa: false`, and the adapter returns 503. The direct enquiry channel does not depend on it: a manufacturer shares `/s/<slug>` (by any means, including pasting it into a WhatsApp chat by hand) and enquiries arrive through the web form.

To unblock: the six items under "WhatsApp: what would be needed" in `docs/HACKATHON_CHECKLIST.md`, including approval to open a public HTTPS tunnel.

## Payment reminders and WhatsApp messaging rules

`POST /api/orders/:id/remind` is built and tested without WhatsApp. It is seller-only, works only on an approved agreement whose deposit is unpaid, is limited to one a day and three per order, and is always recorded on the order (`reminders[]`, channel `in_app`). It never changes approvals, terms or payment state.

WhatsApp delivery follows Meta's customer service window:

- **Inside 24 hours of the buyer's last WhatsApp message:** a free-form text is allowed. The code sends one only if WhatsApp is enabled and the buyer has linked a phone with `LINK <code>`; the reminder is then marked `whatsapp`. The server records the time of each inbound message for this check. Written, never run.
- **Outside the window:** Meta requires a pre-approved template message and the recipient's opt-in. Not built: there is no template, no opt-in or opt-out record, and no template send call. Until those exist, a reminder outside the window stays in the app only.
- Incoming WhatsApp messages are not turned into enquiries. They attach to an existing order of a linked account, as described above.
