# LameWire

Temple College phase 3 project. A retro file-sharing shell for a small STL catalog.

## Requirements

- Node.js 20 or newer (verified with Node.js 20.20.2)

## Install

```bash
npm install
```

## Environment and Stripe test mode

Copy `.env.example` to `.env.local` in the repository root. Both processes read
that file. API environment precedence is host variables, then `.env.local`, then
legacy `.env` defaults. Never commit real keys; `.env.local` is ignored by Git.

The example enables `DEMO_MODE=true`: the seeded catalog can be browsed without
Stripe keys, and the API rejects payment, webhook, and paid-download requests
with HTTP 503 before calling Stripe. It does not simulate a successful purchase.
The API still uses the configured local Postgres database.

To test real Checkout in Stripe's **test mode**:

1. Start Postgres with `docker compose up -d` and follow the database setup in
   [backend/README.md](backend/README.md).
2. In `.env.local`, set `DEMO_MODE=false`, set `STRIPE_SECRET_KEY` to your Stripe
   test secret, and set `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` to your test public key.
   The public key is available to browser code through Next.js; the current
   hosted Checkout flow redirects without Stripe.js. The secret is used only by
   the backend and must never have a `NEXT_PUBLIC_` prefix.
3. Run `stripe listen --forward-to localhost:3001/webhooks/stripe` and put the
   printed webhook signing secret in `STRIPE_WEBHOOK_SECRET` in `.env.local`.
4. Run `npm run dev`. Restart both processes after changing environment values.

Outside demo mode, a missing or blank `STRIPE_SECRET_KEY` stops API startup with
an error naming the variable and the environment file to use. No key value is logged.

Run the environment checks without a database using `npm run test:env --prefix backend`.

## Run

```bash
npm run dev
```

Open http://localhost:3000.

## Production build

```bash
npm run build
npm start
```

## Staging & Production Deployment

LameWire runs as two workspaces (`backend` Hono API + PostgreSQL, and `app` Next.js frontend). Set all secrets in the host environment—never commit real values to Git.

### 1. Database
Provision PostgreSQL (e.g., Neon Free Tier) and set `DATABASE_URL` on the `backend` host.

### 2. Backend (`backend/` -> `https://api.lamewire.store`)
Configure these environment variables on the backend host:
- `DATABASE_URL`
- `FRONTEND_ORIGIN` (deployed `app` URL, e.g. `https://lamewire.store`)
- `API_URL=https://api.lamewire.store`
- `STRIPE_SECRET_KEY` (test-mode `sk_test_...`)
- `STRIPE_WEBHOOK_SECRET` (signing secret `whsec_...` for `https://api.lamewire.store/webhooks/stripe`)
- `SESSION_SECRET` (random secret for HMAC-signed bearer session tokens)
- `ADMIN_USER_IDS` (comma-separated admin user IDs allowed on `GET /monitor/stats`)
- `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`, `CONTACT_RECIPIENT_EMAIL` (or `SMTP_HOST` for local Mailpit)

### 3. Stripe Webhook Endpoint
Register `https://api.lamewire.store/webhooks/stripe` in Stripe (test mode) listening for `checkout.session.completed`, then save its signing secret as `STRIPE_WEBHOOK_SECRET`.

### 4. Frontend (`app/`)
Configure these environment variables on the frontend host:
- `NEXT_PUBLIC_API_URL=https://api.lamewire.store`
- `API_URL=https://api.lamewire.store`

Build with `npm run build` and start with `npm start`.
