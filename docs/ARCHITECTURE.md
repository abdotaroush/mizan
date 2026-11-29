# Architecture

Legend: **[Implemented]** exists and is covered by the checks listed in PROJECT_PLAN.md · **[Planned]** designed only.

## Overview

```
 Android app (Expo / React Native)                       Express API  [Foundation only]
 +-----------------------------------------+             +---------------------------+
 | Screens (Expo Router)     [Implemented] |             | health, errors, limits    |
 | Query cache (TanStack)    [Implemented] |   later     | auth, sync, PostgreSQL    |
 | Data layer + SQLite       [Implemented] | ----------> |                [Planned]  |
 | @mizan/shared             [Implemented] |             +---------------------------+
 +-----------------------------------------+
```

The device database is the source of truth. The app works fully offline and never needs the server.

## Mobile (apps/mobile)

| Layer         | What it is                                                                                                             | Where                                          |
| ------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Routing       | Expo Router, file-based. `Stack.Protected` gates onboarding vs the app; five tabs plus modal and stack screens         | `app/`                                         |
| Screens       | Dashboard, History, Reports, Budgets, Settings (tabs); Add/Edit, Transaction details, Categories, Accounts, Onboarding | `app/`                                         |
| Components    | Text, layout, controls, keypad, charts (plain Views), date picker, bottom sheet, feedback states                       | `src/components/`                              |
| Theme         | Light/dark palettes, spacing, radius, Cairo typography; follows the system or a user override                          | `src/theme/`                                   |
| UI logic      | Keypad reducer, calendar grid, Arabic labels, error messages. Pure and unit-tested                                     | `src/logic/`                                   |
| Data layer    | Repositories and services behind two small interfaces (`SqlExecutor`, `Database`)                                      | `src/data/`                                    |
| Platform glue | RTL forcing, file share/pick, `expo-sqlite` adapter. Thin and untested off-device                                      | `src/platform*.ts`, `src/data/expoDatabase.ts` |

### Data layer

- **Repositories** (`accounts`, `categories`, `transactions`, `budgets`, `settings`, `aggregates`) are factories over a
  `SqlExecutor`. Inside a transaction the same factories are built over the transaction's executor, so atomic multi-step
  operations (onboarding, restore, reset) reuse the same code.
- **Services** compose repositories: dashboard, reports, budget overview, onboarding, backup/restore, CSV.
- **Dependency injection** is limited to `{ newId, now, today }`, which makes dates, ids and clocks deterministic in tests.
- **Testing seam**: the same code runs against `expo-sqlite` on the phone and against Node's built-in `node:sqlite` in
  tests, so SQL, constraints and migrations are exercised for real.
- **Money and dates** go through `@mizan/shared` only.

### State

| Kind                                 | Tool                                              |
| ------------------------------------ | ------------------------------------------------- |
| Component state                      | `useState`                                        |
| Async data from SQLite               | TanStack Query; every write invalidates the cache |
| App-wide settings and the data layer | One React context (`AppProvider`)                 |
| Theme                                | One React context (`ThemeProvider`)               |
| Persistent state                     | SQLite (`settings` table)                         |

### RTL and typography

The app forces RTL at first launch (`I18nManager`), and the Android build declares `supportsRtl` and the `ar`/`en`
locales. In development it reloads itself once; in a release build the user is asked to reopen the app once. A persisted flag guarantees at most one attempt, so a device where forcing RTL does not take effect falls back to a left-to-right layout instead of reloading forever. Cairo is
bundled for Arabic text. Numbers can be shown as 123 or ١٢٣; typed input accepts both.

## Shared package (packages/shared)

`money.ts` (parse, format, checked arithmetic, rounding, currencies), `budget.ts` (progress, status, daily allowance),
`dates.ts` (local-date maths, budget periods, week helpers). Zero runtime dependencies.

## Backend (apps/api) [Foundation only]

Implemented: app factory, env validation, helmet, rate limit, body-size limit, redacted request logs, centralized error
handler, `{data}` / `{error}` envelope, `GET /api/v1/health`. Not implemented: authentication, authorization, any
database, per-user isolation. See DECISIONS.md A-001 for why.

## Backup, export and sync

- **Implemented**: CSV export (formula-injection safe), full JSON backup with checksum, validated restore inside one
  transaction (a bad file changes nothing), delete-all.
- **Planned (Phase 5+)**: per-record last-write-wins sync using the existing UUIDs, `updated_at`, tombstones and
  `sync_state`; an outbox of idempotent operations. No sync engine is built until backup/sync is actually needed.

## Security stance

On-device data is not encrypted at rest beyond OS protection; backups are plain JSON (the UI says so). Passwords, once
introduced, will be hashed with a modern KDF; per-user isolation is enforced server-side on every query; tokens go in
the platform secure store, never in SQLite or logs; the app bundle contains no secrets.
