# Final submission checklist

## Deliverables

| Requirement | Where | State |
|---|---|---|
| Working prototype | `npm run demo:reset` → http://localhost:3000 | Ready. OpenAI features await credits |
| Public-ready codebase | this folder | Local git repository prepared; nothing pushed |
| README, setup instructions | `README.md` | Done |
| MIT licence | `LICENSE` | Done |
| Architecture documentation | `docs/ARCHITECTURE.md`, `docs/API_CONTRACT.md`, `docs/STRIPE.md` | Done |
| One-page product write-up | `docs/ONE_PAGER.md` | Done |
| 2–3 minute demo script | `docs/DEMO.md` | Done (script A with OpenAI, script B without) |
| Security audit | `docs/SECURITY.md`, "Publication audit" | Done, passed |

## Before publishing (your decision; nothing has been pushed)

- [ ] Provide the GitHub repository URL; the local repository is prepared and nothing is pushed
- [ ] `git status --ignored`: `.env`, `data/`, `PROGRESS.md`, `.agents/` and `.claude/` must be listed as ignored
- [ ] Optional: swap the Stripe secret key for a restricted test key (Checkout Sessions: Write)
- [ ] Optional: set a logo and brand colour in the Stripe Dashboard (Settings → Branding)

## When OpenAI credits arrive

- [ ] French message → Tamil translation and proposed terms appear
- [ ] Tamil or English seller reply → EUR prices extracted only when stated
- [ ] Voice note → transcript lands in the message box
- [ ] Update the README status table and `docs/TESTING.md`

## Before the demo

- [ ] `npm run demo:reset`, then `npm run demo:status`
- [ ] Both demo accounts signed in (`data/demo-accounts.txt`)
- [ ] One full rehearsal with the test card; webhook tab shows `[200]`
- [ ] Choose script A or B from `docs/DEMO.md`

## Claims to avoid

- WhatsApp works (it has never been connected)
- AI extraction, if terms were typed by hand
- Real payments or real export settlement (test mode only)
- Any affiliation with Stripe or OpenAI
