# ADR 0001: Authentication Provider and Database for Accounts and Purchases

* **Status:** Proposed
* **Date:** 2026-12-18
* **Deciders:** LameWire Engineering Team
* **Related Epic / Issue:** `[Backend] Decide auth + database (write a short ADR in /docs)`

---

## 1. Context

LameWire is a 3D-printable model marketplace built as a monorepo with a **Next.js frontend (`app/`)** and a **Hono + Prisma 8 backend (`backend/`)** integrated with **Stripe Checkout** and webhook fulfillment.

Currently:
* Orders and idempotency records (`Order` and `StripeEvent`) are stored in **PostgreSQL** via Prisma 8 (`@prisma/orm-postgres`), running locally via Docker Compose.
* Buyers purchase `.stl` files via Stripe Checkout and receive download links via email, without user accounts yet.

To support **user accounts, order history, and saved purchase libraries** while staying within a **$0/month class project budget**, we need to choose:
1. A **database** for storing accounts, sessions, orders, and purchased file entitlements.
2. An **authentication provider** for signing users in and linking purchases to their accounts.

---

## 2. Database Options Considered

### Option A: PostgreSQL (Local Docker + Neon Serverless Postgres for Deployment) — **Chosen**
* **Overview:** Relational SQL database matching our existing Prisma 8 schema (`contract.prisma`), running in Docker locally and hosted on Neon's free tier for shared/staging deployments.
* **Pros:**
  * **Zero migration rewrite:** Our existing `Order` and `StripeEvent` tables, migrations (`backend/migrations/app`), and `@prisma/orm-postgres` toolchain already target PostgreSQL 18.
  * **Strong ACID transactions:** Critical for Stripe webhook idempotency (`forUpdate()` row locks) and linking guest purchases to accounts without race conditions.
  * **Database branching:** Neon provides git-like copy-on-write branches for testing schema changes safely.
* **Cons:**
  * Serverless compute on the free tier experiences a brief (~500 ms) cold-start wake-up after 5 minutes of inactivity.
  * Requires managing schema migrations explicitly as new user/account tables are added.
* **Cost & Free-Tier Limits:**
  * **Cost:** **$0/month** (Neon Free Plan; $0 locally via Docker).
  * **Free-Tier Limits:** 0.5 GB storage per project, 100 compute-hours (CU-hours)/month, up to 10 branches, and autoscaling up to 2 CU (8 GB RAM).

### Option B: Supabase (Managed PostgreSQL)
* **Overview:** Hosted PostgreSQL platform with an integrated REST API, dashboard, and optional storage/auth services.
* **Pros:**
  * Full PostgreSQL compatibility with Prisma 8 and SQL migrations.
  * Built-in table editor UI makes inspecting orders and user records easy during QA.
* **Cons:**
  * **Inactivity pausing:** Free-tier projects automatically pause after **7 days of inactivity**, which can break grading or demos if no requests hit the database for a week.
  * Limited to 2 active free projects per organization.
* **Cost & Free-Tier Limits:**
  * **Cost:** **$0/month** (Supabase Free Plan).
  * **Free-Tier Limits:** 500 MB database storage, 5 GB egress bandwidth, 50,000 monthly active users (MAUs), and automatic pause after 1 week of inactivity.

### Option C: MongoDB Atlas (Document Database)
* **Overview:** Managed NoSQL document database storing JSON-like BSON documents.
* **Pros:**
  * Flexible schema for evolving product metadata.
  * Generous 512 MB shared cluster free tier without weekly auto-pausing.
* **Cons:**
  * **Incompatible with current codebase:** Would require replacing `@prisma/orm-postgres` and rewriting all existing transactional order/webhook queries.
  * Multi-document ACID transactions add complexity compared to relational foreign keys between `User` and `Order`.
* **Cost & Free-Tier Limits:**
  * **Cost:** **$0/month** (M0 Free Tier).
  * **Free-Tier Limits:** 512 MB storage, shared RAM/vCPU, capped at 500 concurrent connections.

---

## 3. Authentication Options Considered

### Option A: Auth.js (NextAuth v5) with Database Sessions & Email Magic Links / OAuth — **Chosen**
* **Overview:** Open-source authentication library integrated directly into our Next.js (`app/`) and PostgreSQL database, supporting passwordless email magic links (reusing our `nodemailer` / SMTP setup) and GitHub/Google OAuth.
* **Pros:**
  * **$0 cost with no user limits:** Self-hosted inside our existing Next.js + Postgres stack with zero per-user or MAU fees.
  * **First-party data ownership:** `User`, `Account`, and `Session` rows live directly in our PostgreSQL database alongside `Order`, enabling simple SQL joins to show a user's purchased `.stl` library.
  * **Reuses existing email infrastructure:** Uses the same SMTP/Mailpit configuration already built for purchase download emails.
* **Cons:**
  * Requires building or styling our own minimal sign-in form and maintaining session middleware between Next.js (`app/`) and Hono (`backend/`).
  * Passwordless email delivery requires valid SMTP credentials in deployed environments.
* **Cost & Free-Tier Limits:**
  * **Cost:** **$0/month** (MIT open-source license).
  * **Free-Tier Limits:** Unlimited users and sessions (bounded only by our PostgreSQL storage/compute limits).

### Option B: Clerk (Hosted Auth-as-a-Service)
* **Overview:** Managed authentication provider offering drop-in React `<SignIn />` UI components, JWT session tokens, and user management dashboards.
* **Pros:**
  * Fastest frontend setup with prebuilt UI components and social login handling.
  * Built-in JWT verification middleware for both Next.js and Hono APIs.
* **Cons:**
  * **External user sync required:** User records live on Clerk's servers, requiring webhooks (`user.created` / `user.updated`) to sync users into our Postgres `Order` table.
  * **Vendor lock-in & pricing cliff:** Moving off Clerk later requires migrating user accounts, and paid tiers start at $25/month once free limits are exceeded.
* **Cost & Free-Tier Limits:**
  * **Cost:** **$0/month** (Hobby / Free Plan).
  * **Free-Tier Limits:** Up to 10,000 monthly active users (MAUs), up to 3 social OAuth connections, and Clerk-branded UI on the free tier.

### Option C: Supabase Auth
* **Overview:** Managed authentication service bundled with Supabase PostgreSQL.
* **Pros:**
  * Supports email/password, magic links, and OAuth out of the box.
  * Stores users directly in Postgres (`auth.users`).
* **Cons:**
  * Tightly couples our auth layer to Supabase's infrastructure and inherits the free-tier 7-day project inactivity pause.
  * Integrating `auth.users` across schemas with Prisma 8's `public` contract requires extra cross-schema configuration.
* **Cost & Free-Tier Limits:**
  * **Cost:** **$0/month** (Supabase Free Plan).
  * **Free-Tier Limits:** 50,000 MAUs, 30-second rate limit on built-in email sends (2 emails/hour using Supabase's default SMTP), and 7-day inactivity pause.

---

## 4. Decision

We will use:
1. **Database:** **PostgreSQL 18** (Docker Compose for local development + **Neon Free Tier** for hosted environments) managed via **Prisma 8**.
2. **Authentication:** **Auth.js (NextAuth v5)** backed by our PostgreSQL database, supporting **email magic links** (via our existing `nodemailer` transport) and **OAuth (GitHub/Google)**.

### Why This Fits LameWire
* **Budget:** Total recurring cost is **$0/month**, comfortably fitting the class budget with generous free-tier limits (0.5 GB storage / 100 CU-hours on Neon; unlimited users on Auth.js).
* **Architecture & Simplicity:** Both `User` accounts and `Order` records live in the same PostgreSQL database. When a user signs in with the same email used at Stripe Checkout, we can immediately associate past and future `Order` records with their `userId` without third-party webhook syncs.
* **Team Velocity:** Preserves 100% of our existing Prisma 8, Stripe webhook, and Mailpit/SMTP tooling.

---

## 5. Consequences & Next Steps

* **Schema Addition:** Future account implementation will add `User`, `Account`, and `Session` models plus an optional `userId` foreign key on `Order` in `backend/prisma/contract.prisma`.
* **API Authorization:** Next.js will issue database-backed session tokens (or signed HTTP-only cookies) validated by Hono middleware on protected routes such as `GET /orders` and `GET /download/:sessionId`.
* **Trade-off Accepted:** We trade Clerk's prebuilt sign-in UI for full ownership of user data in PostgreSQL, zero vendor lock-in, and zero MAU caps.
