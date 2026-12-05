# Security / compliance gates

Prototype only; not legal advice or production approval. Use fictitious data, test accounts, no real payment. App runs with test-only Stripe keys, role checks, salted scrypt password hashes, random hashed sessions, HttpOnly/SameSite cookies, origin check for POST, CSP, request size limits, webhook HMAC and rate limiting. Do not publish this as a real service without hardening. Single merchant should be created by operator locally before any public exposure; current seller signup is first-come-first-served and not verified. Email verification, recovery, persistent rate limits, audit/alerting, encryption/backup, privacy deletion, legal notices and seller eligibility checks are pending. HTTPS mandatory for external deployment. Use a private sandbox and no actual customer data.

Order trust: user messages and AI outputs are untrusted. Humans approve commercial terms. Checkout uses canonical integer amounts. Keep all payment links participant-restricted; do not send card details in chat. For India exports consult Stripe India docs, DGFT/RBI and professional advice; merchant remains responsible for trade restrictions, shipping, taxes and export documentation. No automated compliance claim, no KYC bypass, no unauthorized third-party processing. Meta terms eligibility, data consent, processing agreements and message templates must be checked. Open-source project does not remove provider terms.

## Publication audit

Repeated on 5 December 2026 on the final `main` (all branches, full history): no `.env`, database, log, demo-account or private-notes file is tracked; none of the four key values in the local `.env` appears in any tracked file or any commit; the only key-shaped string in history is the deliberate test fixture `sk-secret-value-should-be-redacted`; commits carry a GitHub no-reply address only; no personal email or local path is tracked. The Gemini key is sent in a request header, never in a URL, and Gemini and Stripe key shapes are redacted from provider error text. (5 December 2026)

Run before making the repository public. Result: nothing sensitive would be published.

| Check | Method | Result |
|---|---|---|
| API keys and secrets in source, docs, tests | Pattern scan for Stripe (`sk_`, `rk_`, `pk_`, `whsec_`), OpenAI (`sk-`), Meta tokens, AWS keys and private-key blocks across every file outside `.env`, `data/` and the vendored Motion bundle | None found |
| `.env` | Listed in `.gitignore`; file mode set to 600 | Not published |
| Local databases and logs | `data/`, `*.sqlite*` and `*.log` are in `.gitignore` | Not published |
| Demo account passwords | Stored only in `data/demo-accounts.txt` | Not published |
| Dry run | Copied the tree, ran `git init` and `git add --dry-run`: the published file list contains no `.env`, a database, a log or anything under `data/` | Pass |
| Personal information | Scan for user names, home-directory paths and email addresses | None in published files |
| Stripe object ids | Scan for session, payment, subscription, customer, event and account ids in tracked files | None found |
| Screenshots | Taken with `@example.test` accounts and sample data | No personal data |
| Browser exposure | Keys are read only in `src/providers.mjs` and `src/server.mjs`; `/api/me` returns booleans (`ai`, `stripe`, `wa`), never a key | Pass |
| Third-party files | Motion (MIT) and Inter (OFL) include their licence files; Stripe wordmark used only as "powered by" | Pass |

Before the first push:

1. Run `git status` and confirm `.env` and `data/` are not listed.
2. Treat sandbox keys as secrets too. If a key is ever pasted into a commit, issue or chat, roll it in the Stripe or OpenAI dashboard.
3. Prefer a restricted Stripe test key (`rk_test_`, Checkout Sessions: Write) in `.env`.
4. The working log (`PROGRESS.md`) and agent tool folders (`.agents/`, `.claude/`) are git-ignored and stay private.
