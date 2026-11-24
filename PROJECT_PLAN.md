# PROJECT_PLAN — Mizan

## Current phase

**Phase 4/5 — MVP UI + API foundation implemented; hardening pending**. Local-first mobile core, primary screens, and API auth/health foundation are in place and verified by tests/typecheck. Device/emulator runtime verification and remaining polish are pending.

## Milestones

| Phase | Status | Notes |
|---|---:|---|
| 0. Environment & skills | Done | Node 26/npm 11/Zorin OS verified; no Android SDK installed; no MCP skills found. |
| 1. Architecture & foundation | Done | Monorepo, shared package, Expo SDK 58 app, Express TS scaffold, docs created. |
| 2. Design system & navigation | In progress | Tokens/theme/strings done; Expo Router + UI components + screens in progress. |
| 3. Local database | Done (verified) | SQLite schema, migrations, seed, repos, backup/reset, 35 mobile DB tests + 32 shared tests passing. |
| 4. Core MVP | In progress | Transactions/categories/budgets/reports/settings wiring into UI. |
| 5. Backend foundation | Planned | Express modular API, auth architecture, validation, tests, PGlite/Postgres strategy. |
| 6. Integration & hardening | Planned | E2E manual checks, security pass, perf, defect fixes. |
| 7. Release preparation | Planned | Android build config, EAS/profile docs, real-device checklist. |

## Completed

- [x] Environment inspection (Node 26.13 / npm 11.20 / Java 21; **Android SDK not installed**; no Docker/Postgres)
- [x] Monorepo workspaces (`apps/mobile`, `apps/api`, `packages/shared`)
- [x] Shared domain: money minor-units, currencies (LYD exponent 3), date/periods, Zod schemas, default categories
- [x] Mobile DB: RawDriver abstraction, expo-sqlite/node-sqlite drivers, migrations, seed, repositories (settings/accounts/categories/transactions/budgets/reports), backup/CSV export, reset
- [x] DB tests: schema/migrations/constraints/seed/finance/budgets/filters/backup-reset (**35 passing**)
- [x] Shared tests: money parsing/formatting, date arithmetic, budget periods (**32 passing**)
- [x] Design system foundation: tokens, ThemeProvider, Arabic strings, formatter, RTL bootstrap
- [x] Expo Router app shell + onboarding + tabs (Dashboard/History/Reports/Settings)
- [x] Core screens: add/edit transaction, transaction detail/delete, budgets, categories, CSV export, JSON backup/restore, reset
- [x] API foundation: Express modular app, config, centralized errors, PGlite/Postgres-ready DB layer, password hashing (scrypt), JWT access/refresh, auth routes, health route
- [x] API tests: health + auth register/login/refresh/me (**8 passing**)
- [x] Docs: README, ARCHITECTURE, DATABASE_SCHEMA, API_SPEC, DECISIONS, PROJECT_PLAN, .env.example

## In progress / next

- [ ] On-device/emulator smoke test (blocked in this env: no Android SDK)
- [ ] UI polish pass (empty/loading/error consistency, accessibility labels, dark theme QA)
- [ ] Category edit/color/icon picker, category budget UI
- [ ] Transaction filters by date/category/account, better history grouping/sums
- [ ] More mobile UI/hook tests (React Native Testing Library)
- [ ] API: user-scoped transaction/category/budget resources + sync scaffold endpoints
- [ ] CI lint/format/test pipeline

## Remaining (MVP)

- [ ] Transaction details bottom sheet/screen
- [ ] Category management UI (create/edit/archive, color/icon)
- [ ] Budget progress + warnings
- [ ] Reports charts (trend + category bars)
- [ ] Settings: currency/theme/month start/numeral style/export/backup/restore/reset
- [ ] Empty/loading/error states across screens
- [ ] Accessibility pass (touch targets, labels, contrast)
- [ ] Mobile component/hook tests
- [ ] API auth foundation + user/profile endpoints
- [ ] README/ARCHITECTURE/DATABASE_SCHEMA/API_SPEC/DECISIONS finalized
- [ ] `npm test` and `npm run typecheck` green across workspaces

## Known issues / risks

- **No Android SDK/emulator in environment**: cannot run `expo run:android` or device smoke tests here; must be verified on user machine/device.
- **API not yet implemented**: only package scaffold exists.
- **Mobile UI not yet implemented**: DB/core only.
- **TypeScript version split**: mobile template uses TS ~6.0.3, shared/api ~5.9.3; watch for typecheck/tooling inconsistencies.
- **npm install scripts warning** for esbuild/parcel watcher (not approved by npm allow-scripts policy); builds still work.

## Assumptions (documented defaults)

- MVP is **local-first, single-device, no login required**. Backend provides future-ready auth/sync foundation but is not required for core local use.
- Default currency **LYD (exponent 3)**; currency selectable at onboarding and in settings. Existing transactions remain in their original currency; MVP reports/budgets are computed in the active currency and warn/ignore mixed-currency rows where applicable.
- **One default cash account** seeded; schema supports multiple accounts/transfers, but MVP UI exposes a simple "payment method/account" selection with default account.
- Transfers/refunds modeled in schema; MVP UI may expose transfers later and keeps refund semantics in domain.
- Budget period supports custom month start day (1-31, clamped to month length).
- Backup export is JSON; restore replaces local data after explicit confirmation. CSV export for transactions.

## Test status

| Workspace | Command | Status |
|---|---|---:|
| `@mizan/shared` | `npm test -w @mizan/shared` | PASS (32) |
| `@mizan/mobile` (DB) | `npm test -w @mizan/mobile -- src/db/__tests__` | PASS (35) |
| `@mizan/mobile` (UI) | TBD | Not started |
| `@mizan/api` | `npm test -w @mizan/api` | PASS (8) |
| Typecheck | `npm run typecheck` | PASS (shared/mobile/api) |
