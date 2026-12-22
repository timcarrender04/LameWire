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

## Production Deployment

LameWire runs as two workspaces (`backend` Hono API + PostgreSQL, and `app` Next.js frontend). Set all environment variables in your hosting provider's dashboard—never commit secrets to Git.

### 1. Database
Provision a hosted PostgreSQL instance (e.g., Neon Free Tier) and copy its connection string as `DATABASE_URL`.

### 2. Backend (`backend/`)
- Set the service root directory to `backend`.
- Configure environment variables:
  - `DATABASE_URL`
  - `FRONTEND_ORIGIN` (public URL of the deployed `app` service)
  - `API_URL` (public URL of this `backend` service, used in email download links)
  - `STRIPE_SECRET_KEY` (Stripe test-mode key, `sk_test_...`)
  - `STRIPE_WEBHOOK_SECRET` (added in Step 3)
  - `SMTP_HOST`, `EMAIL_FROM`, `EMAIL_CONTACT_ADDRESS`, and optional `EMAIL_UNSUBSCRIBE_URL`
- Deploy the service and record its public URL (`https://<backend-host>`).

### 3. Stripe Production Webhook (Test Mode)
1. In the Stripe Dashboard (Test mode), open **Developers -> Webhooks** and add an endpoint pointing to `https://<backend-host>/webhooks/stripe`.
2. Select the checkout completion event handled by `backend/src/app.ts`.
3. Copy the endpoint signing secret (`whsec_...`), set it as `STRIPE_WEBHOOK_SECRET` on the `backend` host, and redeploy `backend`.

### 4. Frontend (`app/`)
- Set the service root directory to `app`.
- Configure environment variables:
  - `NEXT_PUBLIC_API_URL=https://<backend-host>`
  - `API_URL=https://<backend-host>`
- Build with `npm run build` and start with `npm start`.

### 5. Post-Deploy Verification
1. Open the live `app` URL and complete a Stripe test-mode purchase.
2. Confirm `POST /webhooks/stripe` receives `200` responses in Stripe.
3. Redeploy from a clean commit following Steps 2–4 and verify the site still loads and handles checkout.
