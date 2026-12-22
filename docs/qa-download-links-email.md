# QA: Download Links Email

- Unit & Integration Tests (npm test --prefix backend): PASS (12/12 passing, covering single-send email delivery, duplicate event replay, duplicate paid event deduplication, and non-blocking 200 webhook handling on SMTP errors).
- QA Step 1 — Complete test purchase & confirm email arrives: PASS (Verified via Stripe Checkout session + stripe listen webhook forwarding into Mailpit).
- QA Step 2 — Click each link & confirm .stl download: PASS (GET /download/:sessionId served fountain-pen-stand.stl cleanly).
- QA Step 3 — Replay event with Stripe CLI (stripe events resend evt_1UnqKUBRVYLrck6B0j17oNY6) & confirm only one email: PASS (Webhook returned 200 and Mailpit remained at 1 email).
