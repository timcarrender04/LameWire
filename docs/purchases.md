# Purchase history

## Checkout and history

Set `SESSION_SECRET` on the API server. Send the existing signed session as
`Authorization: Bearer <token>` to both `POST /api/checkout` and
`GET /api/purchases` on the storefront. The API routes are `/checkout` and
`/purchases`. Never expose the signing secret to the browser.

Checkout without an authorization header creates a guest order. Invalid
credentials return 401. Reusing a checkout request key requires the same
owner and file list. Generate a new key after an account change.

The signed webhook retrieves the Stripe session and matches it to the saved
order. For a paid session, the API writes the purchase, order update and
event receipt together. The purchase records the order total in minor units,
currency, file IDs and time of first successful webhook processing. The
order lock and unique session ID prevent duplicate purchases. Existing
processed events are not backfilled.

History requires a valid session. It returns `{ purchases: [...] }` with
`orderId`, `fileIds`, `amount`, `currency` and `purchasedAt`, newest first.
The database query always uses the signed identity. Responses omit guest
email and Stripe session IDs, which can grant download access.

## Account integration for #23

Once sign-up is available, have the storefront send the signed session with
checkout. In the server-side account callback, after the provider has
verified the email address, call the following helper from
`backend/src/purchases.ts` using the authenticated account.

```ts
await linkGuestPurchases({
  userId: account.id,
  email: account.email,
  emailVerified: true,
});
```

Repeat on verified sign-in to pick up payments whose webhook arrived late.
Only unclaimed purchases matching the trimmed, lowercased Stripe email
are linked. The update clears the guest address. A payment without a Stripe
email cannot be linked automatically. Never accept identity or verification
status from the request body.

## Local database upgrade

From `backend/`, set `DATABASE_URL` to the intended local database.
Use `npx prisma db migrate` for a clean database or either original migration
tip. The two paths add the missing favorites table or download email column
before adding purchases.

Some databases created from the merged schema already have both features
but carry the favorites-only hash. For these, run
`npx prisma db update --dry-run` and review the proposed changes. Expect
only the purchase table, its constraints and indexes, and nullable
`Order.userId`. Apply with `npx prisma db update` to reconcile the schema.

## Local verification

Point `DATABASE_URL` at a **disposable test database** with the updated
schema. The payment suite clears orders, purchases and webhook receipts.
From the repo root, run
`node --import tsx --test backend/src/*.test.ts data/catalog.test.mjs`.
The suite uses PostgreSQL, signed test webhook payloads and mocked Stripe
responses. No live payment or mail delivery is required.
