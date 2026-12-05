#!/bin/sh
# Deloa demo runner: starts the server and the Stripe webhook forwarder in the background,
# detached from any terminal or browser, on a separate demo database.
#   sh scripts/demo.sh up | down | reset | fresh | status
cd "$(dirname "$0")/.." || exit 1
PORT=3000; B="http://localhost:$PORT"; DB=data/demo.sqlite; ACC=data/demo-accounts.txt
EVENTS=checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired,customer.subscription.deleted,customer.subscription.updated
val() { grep "^$1=" "$2" 2>/dev/null | head -1 | cut -d= -f2-; }
server_pid() { lsof -nP -tiTCP:$PORT -sTCP:LISTEN 2>/dev/null | head -1; }
listener_pid() { pgrep -f "stripe listen.*localhost:$PORT/webhooks/stripe" | head -1; }
alive() { [ "$(curl -s -m 3 -o /dev/null -w '%{http_code}' "$B/api/me")" = 401 ]; }

up() {
  mkdir -p data
  if alive; then echo "Server already running at $B (pid $(server_pid))"
  elif [ -n "$(server_pid)" ]; then echo "Port $PORT is used by another program (pid $(server_pid)). Stop it first."; exit 1
  else
    PORT=$PORT BASE_URL=$B DB_PATH=$DB nohup node --env-file-if-exists=.env src/server.mjs >> data/demo-server.log 2>&1 &
    i=0; until alive || [ $i -ge 20 ]; do sleep 0.5; i=$((i+1)); done
    alive && echo "Server started at $B (database $DB)" || { echo "Server did not start; see data/demo-server.log"; tail -3 data/demo-server.log; exit 1; }
  fi
  if [ -n "$(listener_pid)" ]; then echo "Webhook forwarder already running (pid $(listener_pid))"
  elif ! command -v stripe >/dev/null; then echo "Stripe CLI not installed: webhooks off. Payments are still confirmed when the buyer returns from Checkout."
  elif [ -z "$(val STRIPE_SECRET_KEY .env)" ]; then echo "No STRIPE_SECRET_KEY in .env: webhooks off."
  else
    : > data/stripe-listen.log
    STRIPE_API_KEY="$(val STRIPE_SECRET_KEY .env)" nohup stripe listen --events $EVENTS --forward-to "localhost:$PORT/webhooks/stripe" >> data/stripe-listen.log 2>&1 &
    i=0; until grep -q 'Ready!' data/stripe-listen.log 2>/dev/null || [ $i -ge 60 ]; do sleep 1; i=$((i+1)); done
    grep -q 'Ready!' data/stripe-listen.log && echo "Webhook forwarder started" || echo "Webhook forwarder did not report ready; see data/stripe-listen.log"
  fi
}

down() {
  p=$(listener_pid); [ -n "$p" ] && kill "$p" && echo "Webhook forwarder stopped"
  p=$(server_pid); [ -n "$p" ] && kill "$p" && echo "Server stopped"
  i=0; while [ -n "$(server_pid)" ] && [ $i -lt 10 ]; do sleep 0.3; i=$((i+1)); done
}

signup() { # role name language
  curl -s -m 10 -c "data/.demo-$1.jar" -o /dev/null -w '%{http_code}' -H "Origin: $B" -H 'Content-Type: application/json' -X POST "$B/api/signup" \
    -d "{\"email\":\"$(val "$1_email" $ACC)\",\"password\":\"$(val "$1_password" $ACC)\",\"name\":\"$2\",\"role\":\"$1\",\"language\":\"$3\"}"
}

reset() {
  down
  rm -f $DB $DB-shm $DB-wal
  if [ ! -f $ACC ]; then
    mkdir -p data
    printf '# Demo accounts for the demo database. Sandbox only; this file is git-ignored.\nseller_email=seller@deloa-demo.test\nseller_password=deloa-%s\nbuyer_email=buyer@deloa-demo.test\nbuyer_password=deloa-%s\n' "$(openssl rand -hex 4)" "$(openssl rand -hex 4)" > $ACC
    chmod 600 $ACC
  fi
  up || exit 1
  s=$(signup seller "Kovai Textiles" ta); b=$(signup buyer "Atelier Lyon" fr)
  # The manufacturer gets a saved business profile, so the permanent enquiry link exists from the start.
  p=$(curl -s -m 10 -b data/.demo-seller.jar -o /dev/null -w '%{http_code}' -H "Origin: $B" -H 'Content-Type: application/json' -X POST "$B/api/profile" \
    -d '{"businessName":"Kovai Textiles","description":"Made-to-order cotton bags and home textiles, printed or embroidered with your brand.","city":"Coimbatore","region":"Tamil Nadu","country":"India","products":["Custom cotton tote bags","Printed cotton pouches","Embroidered table linen"],"languages":["ta","en"],"minOrder":50,"leadDays":21}')
  rm -f data/.demo-seller.jar data/.demo-buyer.jar
  [ "$s" = 201 ] && [ "$b" = 201 ] && [ "$p" = 200 ] && echo "Clean demo ready: Kovai Textiles (seller, Tamil, link $B/s/kovai-textiles) and Atelier Lyon (buyer, French). Logins are in $ACC" \
    || { echo "Account creation failed (seller $s, buyer $b, profile $p)"; exit 1; }
}

# Empty database and no accounts: use this when the demo starts with a manufacturer signing up through onboarding.
fresh() { down; rm -f $DB $DB-shm $DB-wal; up || exit 1; echo "Empty demo ready: no accounts yet. The first manufacturer to sign up becomes the sandbox merchant."; }

status() {
  alive && echo "Server:            running at $B" || echo "Server:            NOT running (sh scripts/demo.sh up)"
  [ -n "$(listener_pid)" ] && echo "Webhook forwarder: running" || echo "Webhook forwarder: NOT running"
  case "$(val STRIPE_SECRET_KEY .env)" in sk_test_*|rk_test_*) echo "Stripe key:        test key present";; "") echo "Stripe key:        missing";; *) echo "Stripe key:        NOT a test key (the server will refuse it)";; esac
  [ -n "$(val STRIPE_WEBHOOK_SECRET .env)" ] && echo "Webhook secret:    present" || echo "Webhook secret:    missing"
  p="$(val AI_PROVIDER .env)"; p=${p:-openai}
  if [ "$p" = gemini ]; then # one minimal real request: tells "ready" apart from "key accepted but quota used up"
    k="$(val GEMINI_API_KEY .env)"; m="$(val GEMINI_MODEL .env)"; m=${m:-gemini-3.5-flash-lite}
    if [ -z "$k" ]; then echo "AI (Gemini):       no GEMINI_API_KEY in .env"
    else
      r=$(curl -s -m 30 "https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent" -H "x-goog-api-key: $k" -H 'Content-Type: application/json' -d '{"contents":[{"parts":[{"text":"ok"}]}],"generationConfig":{"maxOutputTokens":8}}')
      case "$r" in *RESOURCE_EXHAUSTED*) echo "AI (Gemini):       key accepted, QUOTA REACHED (translation, extraction and voice will fail until it resets)";;
        *'"error"'*) echo "AI (Gemini):       request rejected (check GEMINI_API_KEY and GEMINI_MODEL)";;
        *'"candidates"'*) echo "AI (Gemini):       READY ($m answered)";; *) echo "AI (Gemini):       unreachable";; esac
    fi
  elif [ "$p" = openai ]; then
    k="$(val OPENAI_API_KEY .env)"; m="$(val OPENAI_MODEL .env)"; m=${m:-gpt-4.1-mini}
    if [ -z "$k" ]; then echo "AI (OpenAI):       no OPENAI_API_KEY in .env"
    else
      r=$(curl -s -m 30 https://api.openai.com/v1/responses -H "Authorization: Bearer $k" -H 'Content-Type: application/json' -d "{\"model\":\"$m\",\"store\":false,\"input\":\"ok\",\"max_output_tokens\":16}")
      case "$r" in *insufficient_quota*) echo "AI (OpenAI):       key accepted, NO CREDITS (translation, extraction and voice will fail)";;
        *'"error": {'*|*'"error":{'*) echo "AI (OpenAI):       request rejected (check the key and OPENAI_MODEL)";;
        *'"status"'*) echo "AI (OpenAI):       READY ($m answered)";; *) echo "AI (OpenAI):       unreachable";; esac
    fi
  else echo "AI:                AI_PROVIDER must be gemini or openai"
  fi
}

case "$1" in up) up;; down) down;; reset) reset;; fresh) fresh;; status) status;; *) echo "usage: sh scripts/demo.sh up|down|reset|fresh|status"; exit 1;; esac
