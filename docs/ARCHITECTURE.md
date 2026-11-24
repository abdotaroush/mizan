# Architecture

Legend: **[Implemented]** exists and is verified · **[Planned]** designed only.

## Overview

```
 Android app (Expo / React Native)                 Express API  [Foundation only]
 +------------------------------------+            +---------------------------+
 | Screens (Expo Router)   [Planned]  |            | routes -> services ->     |
 | Feature modules         [Planned]  |   later    | repositories  [Planned]   |
 | Repositories + SQLite   [Planned]  | ---------> | PostgreSQL    [Planned]   |
 | @mizan/shared           [Implemented]            | health, errors, limits    |
 +------------------------------------+            +---------------------------+
```

The device database is the source of truth. The server (later) is a backup and sync target, never required for
daily use.

## Mobile (apps/mobile)

- **Routing**: Expo Router (file-based) with typed routes enabled. [Implemented: root layout + placeholder]
- **Structure [Planned]**: feature-based modules (`features/transactions`, `features/budgets`, ...), each with
  `components/`, `hooks/`, `data/` (repositories), plus `core/db`, `core/design` (tokens), `core/i18n`.
- **Data layer [Planned]**: repository functions over `expo-sqlite`. A repository earns its place because it is the single
  place that enforces money rules, transactions, and soft-delete semantics, and it is the seam where sync attaches later.
  No abstraction beyond that.
- **State [Planned]**: component state for UI; TanStack Query for async DB reads and later API calls; a small context for
  theme and locale; persisted settings in SQLite. Deliberately not one global store.
- **Money and dates**: only through `@mizan/shared`. No arithmetic on floats anywhere.

## Shared package (packages/shared) [Implemented]

`money.ts` (parsing, formatting, checked arithmetic, currency table), `budget.ts` (progress and status),
`dates.ts` (local-date maths and budget periods). 43 unit tests. Zero runtime dependencies.

## Backend (apps/api)

- Layers [Planned for features]: route -> controller/service -> repository. Modules under `src/modules/<name>`.
- **Implemented**: app factory, env validation (fail-fast), helmet, rate limit, JSON size limit, request logging with
  redaction, centralized error handler (never leaks internals), consistent envelope, `GET /api/v1/health`.
- **Not implemented**: authentication, authorization, any database, user data isolation. These are Phase 5.

## Offline-first and sync

- **Implemented**: nothing yet beyond the money/date primitives.
- **Planned (Phase 3)**: UUID ids, `updated_at`, soft-delete tombstones, `sync_state`, versioned migrations, foreign keys
  on, atomic multi-row writes.
- **Planned (Phase 5+)**: client outbox of idempotent operations, per-record last-write-wins (single-user data), server
  assigns no ids. No sync engine is built until backup/sync is actually needed.

## Security stance

Passwords (when introduced) hashed with a modern KDF; per-user isolation enforced server-side on every query; tokens in
the platform secure store, never in SQLite or logs; secrets only via environment, never in the app bundle.
