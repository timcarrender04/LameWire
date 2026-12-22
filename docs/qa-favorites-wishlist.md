# QA: Favorites / Wishlist

Added end-to-end Favorites / Wishlist functionality across the PostgreSQL schema, Hono backend API, and Next.js frontend.

## Changes

- **Database & Contract (`backend/prisma/`, `backend/migrations/`)**: Added the `Favorite` model and generated/applied the `20261218T1754_add_favorites` PostgreSQL migration.
- **Backend API (`backend/src/favorites.ts`, `backend/src/app.ts`)**: Implemented `GET /favorites`, `POST /favorites/:fileId`, and `DELETE /favorites/:fileId` scoped to the authenticated user (`x-user-id`), with CORS configured for `GET`, `POST`, `DELETE`, and `OPTIONS`.
- **Frontend UI (`app/src/context/FavoritesContext.tsx`, `app/src/app/wishlist/page.tsx`)**: Wired `FavoritesContext` for optimistic favorite toggling and persistence across page reloads. Added the `/wishlist` page connected to `useFavorites()` to view and manage saved catalog items.
- **Maintenance (`backend/src/orders.ts`)**: Updated `Order` mutations from `.update()` to `.updateAll()` for Prisma ORM 8 compatibility.

## Verification

- Verified `GET`, `POST`, and `DELETE /favorites` endpoints return `200 OK` and persist in PostgreSQL.
- Verified catalog heart toggles, `/wishlist` view rendering, and persistence across browser reloads (`F5`).
- Verified catalog tests (`2/2` passing) and backend payment/webhook integration tests (`9/9` passing).
