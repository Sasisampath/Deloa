# Deploying Deloa

Deloa is one Node process (no dependencies, no build) plus a SQLite file. Any host works if it gives you a persistent disk, HTTPS and server-side environment variables. A static-only host does not work: authentication, Gemini and Stripe all run in the server.

Test mode only: the server refuses any Stripe key that is not `sk_test_` or `rk_test_`.

## Environment

| Variable | Value on a deployed server |
|---|---|
| `BASE_URL` | The public HTTPS origin, e.g. `https://deloa.example.com`. Used for Stripe return URLs, the cookie `Secure` flag and the origin check on every POST |
| `PORT` | Port the process listens on (default 3000; the Dockerfile uses 8080) |
| `DB_PATH` | A file on the persistent disk, e.g. `/data/deloa.sqlite` |
| `TRUST_PROXY` | `true` behind a reverse proxy, so rate limits count real visitors. Never set it when the server is reached directly |
| `AI_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL` | `gemini`, a Google AI Studio key, `gemini-3.5-flash-lite` |
| `STRIPE_SECRET_KEY` | A test key |
| `STRIPE_WEBHOOK_SECRET` | The signing secret of the **deployed** webhook endpoint (below), not the one printed by the Stripe CLI |

Keep these in the host's secret store or a root-only file. Never commit them.

## Stripe webhook for the deployed URL

Once the public URL exists, create the endpoint in the Stripe sandbox and put its signing secret in `STRIPE_WEBHOOK_SECRET`:

```bash
stripe webhook_endpoints create \
  --url https://YOUR-HOST/webhooks/stripe \
  --enabled-events checkout.session.completed \
  --enabled-events checkout.session.async_payment_succeeded \
  --enabled-events checkout.session.async_payment_failed \
  --enabled-events checkout.session.expired \
  --enabled-events customer.subscription.updated \
  --enabled-events customer.subscription.deleted \
  --api-key "$STRIPE_SECRET_KEY"
```

The response contains `secret` (`whsec_...`) once. Checkout return URLs need no Stripe setting: the server builds them from `BASE_URL`.

## Option A: one small VM (Google Compute Engine)

Needs a Google Cloud project with billing enabled. An `e2-micro` in `us-central1`, `us-east1` or `us-west1` with a 30 GB standard disk is within Google's always-free allowance; check current terms before relying on it.

```bash
gcloud compute instances create deloa --zone us-central1-a --machine-type e2-micro \
  --image-family debian-12 --image-project debian-cloud --boot-disk-size 30GB \
  --tags http-server,https-server
gcloud compute firewall-rules create deloa-web --allow tcp:80,tcp:443 --target-tags http-server,https-server
```

On the VM: install Node 24 and Caddy, copy the repository (`git clone https://github.com/Sasisampath/Deloa.git`), write `/etc/deloa.env` (mode 600) with the variables above, and run it under systemd:

```ini
# /etc/systemd/system/deloa.service
[Service]
WorkingDirectory=/opt/deloa
EnvironmentFile=/etc/deloa.env
ExecStart=/usr/bin/node src/server.mjs
Restart=always
User=deloa
```

Caddy gets a certificate automatically for a name pointing at the VM's IP. Without a domain, `34-1-2-3.sslip.io` resolves to `34.1.2.3`:

```
# /etc/caddy/Caddyfile
34-1-2-3.sslip.io {
    reverse_proxy localhost:3000
}
```

Set `BASE_URL=https://34-1-2-3.sslip.io`, `TRUST_PROXY=true`, `DB_PATH=/var/lib/deloa/deloa.sqlite`. Delete the instance when the event is over.

## Option B: container host with a volume (for example Fly.io)

The repository has a `Dockerfile` (Node 24, volume at `/data`, `TRUST_PROXY=true`). Mount a volume at `/data`, set the secrets above as platform secrets, and set `BASE_URL` to the platform's HTTPS URL. Run exactly one instance: SQLite is a single-writer file.

## After the first start

1. `GET /api/me` returns `401` (server is up). The database is created on first start.
2. Sign up a manufacturer. The sandbox allows one manufacturer; the first signup becomes the merchant.
3. Walk the journey once with Stripe's test card `4242 4242 4242 4242` and confirm the order turns paid from the webhook, then check the endpoint's delivery log in the Stripe Dashboard shows `200`.
4. Back up `DB_PATH` if the data matters; the file holds accounts and password hashes.

The two demo accounts are made by `npm run demo:reset`, which also starts a local Stripe CLI forwarder, so it is for a laptop. On a server, sign up through the site instead.
