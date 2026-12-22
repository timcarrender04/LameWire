# QA: ADR 0001 — Auth Provider and Database Decision

## Summary

Adds Architecture Decision Record `docs/adr/0001-auth-and-database.md` documenting our technology choices, trade-offs, costs, and free-tier limits for user accounts and purchase history.

## Key Decisions

- Database: PostgreSQL 18 (Docker Compose locally + Neon Free Tier at $0/month for hosted environments) managed via our existing Prisma 8 setup.
- Authentication: Auth.js (NextAuth v5) at $0/month backed directly by PostgreSQL, supporting passwordless email magic links (reusing our nodemailer transport) and OAuth.

## Acceptance Criteria Checklist

- [x] /docs/adr/0001-auth-and-database.md exists
- [x] Lists at least 2 options per choice (3 database options and 3 auth options) with pros and cons
- [x] States final decision, cost ($0/month), and exact free-tier limits
- [ ] Team reviewed and approved in PR (ready for Week 4 team review)
