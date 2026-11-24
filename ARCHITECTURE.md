# ARCHITECTURE — Mizan

## 1. System overview

Mizan is a **local-first, Arabic-first** personal finance app. The mobile app owns the user experience and the primary data store (SQLite). A Node/Express API provides a secure, versioned foundation for future auth, backup, and multi-device sync.

```text
+---------------------------+        HTTPS/JSON (future)        +---------------------------+
| Expo React Native App     | <-------------------------------> | Express API (modular)     |
| - Expo Router             |                                   | - Auth/Profile/Sync       |
| - SQLite (expo-sqlite)    |                                   | - Zod validation          |
| - Repositories/hooks      |                                   | - PGlite/Postgres         |
+-------------+-------------+                                   +-------------+-------------+
              |                                                           |
              v                                                           v
      Local SQLite file                                          Server DB (PGlite dev /
      (source of truth)                                          Postgres prod)
```

## 2. Monorepo

- `apps/mobile` — Expo app
- `apps/api` — Express API
- `packages/shared` — pure domain: money/date/currency/categories/Zod schemas/contracts
- `docs` — living documentation

Shared package rules: no React Native, no Express, no Node-only APIs. Only deterministic domain logic.

## 3. Mobile architecture

### Pattern
Feature-first + layered boundaries:

```text
app/                    # Expo Router routes (thin screens/layouts)
src/
  core/                 # theme, i18n, formatters, ids, utils
  db/                   # sqlite driver, migrations, seed, repositories
  features/             # feature hooks/components/domain helpers
  components/           # reusable UI primitives
  store/                # small global Zustand state
```

### Boundaries
- **UI**: renders state, collects input; no SQL, no money math.
- **Hooks/services**: orchestrate repository calls, map to view models.
- **Repositories**: SQL queries/mutations, transactions, mapping rows to domain types.
- **Domain/shared**: money parsing/formatting, date periods, validation schemas.

### State management
| State | Tool | Why |
|---|---|---|
| Form | react-hook-form + zod | fast validation, minimal rerenders |
| Global app | Zustand | tiny, explicit (settings, ready, revision) |
| Persistent | SQLite + repository hooks | source of truth, offline |
| Server (future) | fetch wrapper / TanStack Query when sync enabled | cache/invalidation |

`revision` in Zustand is bumped after writes; hooks depending on `revision` refetch. This keeps MVP simple without introducing a heavy data layer before sync exists.

## 4. Data layer

- `RawDriver` interface abstracts SQLite execution; `expo-sqlite` on device, `node:sqlite` for tests.
- `Database` serializes operations through a queue to keep `BEGIN IMMEDIATE` transactions safe.
- Migrations are append-only, versioned by `PRAGMA user_version`.
- Seed is idempotent and runs once when settings table is empty.
- Repositories return typed domain objects; all SQL lives in `src/db/repositories`.

## 5. Financial integrity

- Money: `amountMinor: integer`, `currency`, `exponent` from currency metadata. No floats.
- Input parsing rejects over-precision and values > 1e15 minor units.
- Aggregations in SQL use integer SUM/CASE; UI formats only.
- Transfers: single row, two accounts; excluded from income/expense reports; affect account balances only.
- Refunds: explicit type, reduce net expense; never counted as income.
- Soft delete: `deleted_at` set, excluded from reads/aggregates; undo restores.
- Calendar date `occurred_on` drives period grouping; `occurred_at` UTC drives ordering.

## 6. Backend architecture

Modular monolith, layered inside modules:

```text
src/
  app.ts                 # express app composition
  server.ts              # listen/bootstrap
  config/                # env parsing
  core/                  # errors, logger, middleware, db
  modules/
    auth/
    users/
    health/
    sync/ (scaffold)
```

Each module: `routes -> controller -> service -> repository -> db`. Zod validates inputs at edge. Errors flow to centralized error handler with stable error codes.

## 7. Security

- No secrets in mobile bundle; `.env` only on API, `.env.example` committed.
- Password hashing: argon2id (preferred) or bcrypt; never plaintext.
- Auth: short-lived access JWT + refresh token rotation; refresh tokens stored hashed when persisted.
- API: helmet, CORS allowlist, rate limit auth endpoints, body size limit, parameterized SQL only.
- Mobile local data: SQLite in app sandbox; backup files are user-exported and treated as sensitive.
- Logs: redact authorization headers, tokens, passwords.

## 8. Sync strategy (planned)

Not implemented in MVP. Design constraints already in place:
- UUIDv7 ids generated offline.
- `updated_at`, `version`, `deleted_at`, `sync_status`.
- Future sync: push local pending changes, pull remote cursor; server enforces ownership; conflict policy documented before enabling (default last-write-wins for metadata, explicit merge for money rows).

## 9. Testing strategy

- **Shared**: Vitest unit tests for money/date/validation.
- **Mobile DB**: Jest + node:sqlite driver, same SQL/migrations as production.
- **Mobile UI**: React Native Testing Library for key components/hooks (phased).
- **API**: Vitest + Supertest against PGlite test DB.
- **Financial invariants**: zero/negative/huge/decimal precision/month boundaries/leap years/transfers/refunds/edit/delete/migration.

## 10. Tradeoffs

- No cloud sync in MVP: simpler, reliable offline, but no multi-device. Mitigated by backup/restore and sync-ready schema.
- Zustand revision invalidation instead of full query cache: simple for local DB; may need TanStack Query or custom subscription layer when data grows.
- PGlite for API dev/test: convenient and no external DB dependency; validate against real Postgres before production deployment.
