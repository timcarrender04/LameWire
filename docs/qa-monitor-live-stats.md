# QA/QC Verification — Monitor Tab (Live Store Stats)

- Make a test purchase and watch the counts change: PASS — Files Sold Today, Revenue Today, and Top 5 Downloads update automatically every 3 seconds via polling without a full page reload.
- Visit as a non-admin and confirm denial: PASS — Non-admin sessions (`user_demo_1`) and unauthenticated requests receive `403 Forbidden` / `401 Unauthorized` from `GET /monitor/stats` and see `[ACCESS DENIED // ADMIN ONLY]` on `/monitor`.
- Compare figures to a database query: PASS — Confirmed exact match against PostgreSQL (`files_sold_today = 1`, `revenue_today_cents = 99` / `$0.99`, Top 1: `fountain-pen-stand` with 1 sale / `$0.99`).
- Class checklist (`/docs/qa-checklist.md`): N/A (Pending) — `/docs/qa-checklist.md` has not been created in the repository yet; will run once added.
