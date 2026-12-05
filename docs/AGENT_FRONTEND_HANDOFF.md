# Deloa frontend handoff for Claude

The local `frontend/agent-experience` branch starts at `1ad8075` and integrates with `backend/sales-lifecycle` at `8c9900b`. The contract and backend source stay in Claude’s branch. The product has one application entry at `/`, including existing Stripe returns.

## Changed files

| Path | Change |
|---|---|
| `public/index.html` | Landing, public enquiry, scoped account forms and desktop workspace panels around the existing Living Deal |
| `public/app.js` | Session handoff, profile persistence, order selection, agreement source and buyer claim integration |
| `public/i18n.js` | Signup copy for manufacturers and buyers in the existing languages |
| `public/product/sales.js` | Dashboard metrics, permanent link, Ask Deloa, enquiry inbox, public enquiry and conversion |
| `public/product/product.css` | Responsive product layouts, full-width workspace and desktop presentation frame |
| `public/agent/` | Approved onboarding, SVG face, browser dictation, profile review and stock portrait assets with attribution |
| `frontend-tests/` | Browser checks for onboarding and the two-account product journey |
| `docs/BUILD_PLAN.md` and this handoff | Frontend scope and validation record |

## Contract details

- Manufacturer onboarding prefills the account name and calls authenticated `POST /api/profile` after sign-up. Failed writes retain the answers and present a retry. The frontend preserves unrelated profile fields during profile edits because the endpoint replaces the whole profile. Product entries support 80 characters per API item. Local storage for the current tab retains the full text and market preferences. The transactional destination remains France.
- Permanent links are taken from `GET /api/me`. The public page fetches the manufacturer profile and submits without requiring an account. The tab retains its claim token while the buyer signs up or signs in. Successful conversion opens the existing Living Deal and clears the token.
- Ask Deloa sends messages to the selected editable order’s `/message` endpoint. The model’s clarification and draft terms come from the server. Manual terms and approvals use the existing controls. Billing and deposits use the existing Stripe Checkout paths.
- The dashboard reads enquiry records and statistics from the API. Paid status and amounts come from verified server order responses. Opening a payment row uses the agreement view. Stripe returns still call reconciliation before displaying paid.
- The approved onboarding runs inside the presentation frame on desktop. Touch devices use the full viewport. The manufacturer workspace uses the full window on desktop and mobile.

## Local verification

Run `npm test` from the sales-lifecycle server checkout with the integrated `public/` files. All 39 tests passed. The frontend browser regressions use installed Playwright and Chrome with isolated databases and test accounts.

- `node frontend-tests/agent.browser.cjs` starts its own server. Set `DELOA_SERVER_DIR` to test Claude’s server revision and profile persistence too.
- `node frontend-tests/product.browser.cjs` requires a fresh sales-lifecycle server. Point `DELOA_TEST_URL` at that server. Set `DELOA_SCREENSHOTS` to capture the screens. `STRIPE_TEST=1` exercises configured Stripe sandbox Checkout using published test values. [Stripe’s testing guide](https://docs.stripe.com/testing#cards).
- `node frontend-tests/receipt.fixture.browser.cjs` checks an unpaid return and a verified receipt after a signed local Stripe fixture webhook. Point `DELOA_SERVER_DIR` at the integrated sales-lifecycle checkout.
- `PLAYWRIGHT_PATH` can point to an already installed Playwright package. The app itself has no browser test or paid package dependency.
- The local integrated preview runs Claude’s server revision against this branch’s `public/`. The backend contract, database schema, auth security, Stripe logic and webhooks were left to the backend branch.

## Integration notes

The two-account browser journey passed from marketing through signup, saved profile, permanent link, anonymous enquiry, buyer conversion, explicit terms, mutual acceptance and payment readiness. Returning sign-in and the 390 px touch viewport passed. The real Stripe sandbox opened Checkout with the exact €156.00 deposit, but its hosted form returned “Please try again” on submission. A separate signed local webhook fixture confirmed the buyer receipt, seller payment status and metric totals. The browser also confirmed that an unpaid Checkout return could not mark the order paid.

The configured OpenAI account returned HTTP 429 with zero remaining credits. The browser showed an error and preserved the draft, and both parties completed the deal with explicit terms. Live successful AI extraction remains unverified. Onboarding dictation uses browser recognition and depends on the browser service and microphone permission. Native recognition success and physical-device behavior remain unverified.

The new workspace and public enquiry copy is in English. Existing onboarding, signup guidance, and Living Deal messages retain their English, French and Tamil support.
