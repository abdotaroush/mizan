# DECISIONS — Mizan

## D-001 — Local-first MVP, backend as foundation
- **Decision**: MVP works fully offline with Expo SQLite as source of truth. Express backend is built as modular foundation for auth/sync/backup, not a hard dependency for local MVP.
- **Why**: Core problem is fast personal tracking; network dependency harms trust and daily use. Sync/conflict resolution is high complexity.
- **Alternatives**: cloud-first (Supabase/Firebase/custom API-first). Rejected for MVP due to auth/sync/conflict/ops complexity.
- **Status**: Accepted.

## D-002 — Money as integer minor units
- **Decision**: Store all money as `amount_minor` integer + `currency` + currency exponent; no JS float math.
- **Why**: Financial correctness; avoids `0.1+0.2` and rounding drift. Supports LYD (3 decimals) and JPY (0).
- **Alternatives**: decimal strings, bigint libs, floats with rounding. Minor-unit integers chosen for SQLite simplicity and exact aggregation.
- **Status**: Accepted.

## D-003 — Calendar date vs timestamp
- **Decision**: Transactions store `occurred_on` (YYYY-MM-DD local calendar date) and `occurred_at` (ISO UTC timestamp).
- **Why**: Budget/report grouping must follow the user's calendar day, not UTC midnight shifts.
- **Status**: Accepted.

## D-004 — Soft deletes and sync-ready fields
- **Decision**: User data rows include `created_at`, `updated_at`, `deleted_at`, `sync_status`, `version`; IDs are UUIDv7.
- **Why**: Enables future sync/tombstones/audit without rewriting schema.
- **Alternatives**: hard deletes. Rejected due to sync/restore/history risk.
- **Status**: Accepted.

## D-005 — Expo + React Native + Expo Router
- **Decision**: Use Expo SDK 58, React Native, TypeScript, Expo Router.
- **Why**: Matches required stack; fast iteration; file-based routing; good Android support.
- **Risk**: Expo SDK changes quickly; follow versioned docs.
- **Status**: Accepted.

## D-006 — State management split
- **Decision**: React Hook Form for forms; Zustand for small global app state (settings/theme/bootstrap/revision); SQLite repositories/hooks for persistent data; simple fetch wrapper for future backend.
- **Why**: Avoids putting everything in one global store; keeps server/persistent/local state separate.
- **Alternatives**: Redux Toolkit, TanStack Query everywhere. Query is useful for backend; MVP primary data is local DB so repository+revision hooks are simpler.
- **Status**: Accepted.

## D-007 — Shared package scope
- **Decision**: `@mizan/shared` contains pure domain primitives/schemas/constants only (money/date/currency/category/validation/contracts).
- **Why**: Reuse validation and money rules across mobile/api without coupling to React Native or Express.
- **Alternatives**: duplicate logic or large shared UI package. Rejected.
- **Status**: Accepted.

## D-008 — Category deletion strategy
- **Decision**: Archive categories; do not hard-delete categories referenced by history. Prevent archiving last category of a kind.
- **Why**: Preserves historical reports and integrity.
- **Status**: Accepted.

## D-009 — Transfers/refunds modeling
- **Decision**: Model `transfer` and `refund` as explicit transaction types. Transfers move money between accounts and are excluded from income/expense reports. Refunds reduce net expense of the related expense category and do not count as income.
- **Why**: Prevents inflated income/expense and broken net-worth.
- **Status**: Accepted (refund UI may be deferred post-MVP).

## D-010 — Backend database strategy
- **Decision**: API uses PGlite for local dev/tests and can target Postgres via `DATABASE_URL`; schema uses integer minor units and UUIDs aligned with mobile.
- **Why**: No Postgres installed in environment; PGlite gives real SQL semantics for tests while keeping Postgres migration path.
- **Alternatives**: SQLite on server, in-memory mocks. Rejected: weaker parity with future cloud Postgres.
- **Status**: Accepted.

## D-011 — Authentication scope
- **Decision**: Implement auth architecture and endpoints (register/login/refresh/profile) with secure password hashing and JWT access + refresh tokens; mobile MVP remains usable without login.
- **Why**: Required backend foundation and future sync; avoid blocking local MVP.
- **Status**: Accepted.

## D-012 — Backup/restore
- **Decision**: JSON backup contains settings/accounts/categories/transactions/budgets; restore is full replace after confirmation. CSV export for transactions.
- **Why**: Simple, inspectable, offline, supports migration and user trust.
- **Risk**: Backup file contains sensitive data; warn user and keep local unless they share.
- **Status**: Accepted.
