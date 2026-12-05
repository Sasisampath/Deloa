# UX / motion design

## Design goal
The Living Deal is the product, not a generic chatbot. The UI should make an actual transaction state visible. Use a calm off-white canvas, ink text, emerald accents and restrained typography; no globe graphics, flags, animation theater or fake status.

## Journey
1. Sign up as buyer or seller, choose language. 2. Buyer starts an enquiry. 3. Message translates; proposed terms appear with Apply and original text. 4. Seller proposes explicit EUR terms and reviews. 5. Both approve exact version. 6. Agreement becomes payment-ready; buyer opens hosted Stripe Checkout. 7. Actual webhook changes deal to Deposit received. 8. Both views reflect same state.

## Aha sequence
- Proposal reveals field-by-field with subtle 180–250ms transitions; users confirm AI proposals before committing.
- Changing quantity highlights changed fields, clears pricing and approval chips. Active checkout must first close at Stripe, then editing becomes available. Do not animate invalidation until server confirms it.
- When second approval arrives, both approval chips converge into a single ready-to-pay state. Target future motion: 300–450ms transformation into deposit CTA, no fake loading. Current starter has state background transition, changed-field flash and paid-state scale animation; full merging choreography is not built.
- Paid animation occurs only on real provider-verified status. Honor reduced motion, keyboard access, readable labels, pending/error states.

## WhatsApp
A voice note or text can be the entry point after linking. The secure web deal is the source of truth. Never accept approval merely from an AI-inferred phrase. Keep original text and translated content available; localize commercial terms and labels, not just the chat. For the final demo use two devices or isolated browser sessions.
