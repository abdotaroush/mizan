# Project plan

**Current state:** Phases 0-4 and the offline part of Phase 6 are implemented and verified. The app **now runs on an
Android emulator** (Pixel API 35, Expo Go): onboarding, setup and the dashboard were exercised. The next gate is a
**real phone**. Phase 5 (backend features) is intentionally deferred.

## Status by phase

| Phase                          | Status               | Notes                                                                                                                 |
| ------------------------------ | -------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 0 Environment and skills       | Done (sandbox only)  | See TOOLING.md                                                                                                        |
| 1 Foundation                   | Done                 | Monorepo, TS, lint, format, git, docs                                                                                 |
| 2 Design system and navigation | Done                 | Tokens, light/dark, Cairo, RTL forcing, components, tabs                                                              |
| 3 Local database               | Done                 | Migration, repositories, constraints, 126 mobile tests on real SQL                                                    |
| 4 Core MVP                     | Done                 | All ten screens below                                                                                                 |
| 5 Backend                      | Foundation only      | Health, validation, errors, limits. No auth/DB/sync (A-001)                                                           |
| 6 Integration and hardening    | Partial              | Offline behaviour, integrity and backup tested; emulator smoke test passed; no real-device testing, no security audit |
| 7 Release                      | Prepared, unverified | Icon, splash, `eas.json`, RELEASE.md. No build was produced                                                           |

## Screens

| Screen                                                                                                  | Status      |
| ------------------------------------------------------------------------------------------------------- | ----------- |
| Onboarding (currency, first account, budget, cycle day)                                                 | Implemented |
| Dashboard (remaining budget, daily allowance, totals, categories, daily chart, comparison, recent)      | Implemented |
| Add / Edit (keypad, expense/income/transfer, date picker, note)                                         | Implemented |
| Transaction details (edit, delete)                                                                      | Implemented |
| History (search, filters, sort, date groups, paging)                                                    | Implemented |
| Categories (create, edit, delete custom)                                                                | Implemented |
| Budgets (overall, per category, unbudgeted spending, history)                                           | Implemented |
| Reports (period navigation, income vs expense, categories, daily, weekly, averages, budget performance) | Implemented |
| Settings (theme, digits, currency change, cycle day, accounts, CSV, backup, restore, reset)             | Implemented |
| Accounts (create, edit, delete)                                                                         | Implemented |

## Verification log

| Check                                  | Result                                                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `npm test`                             | **195 passing**: shared 56, mobile 126, API 13                                                               |
| `npm run typecheck`                    | exit 0 (shared, API, mobile, including generated typed routes)                                               |
| `npm run lint`, `npm run format:check` | clean                                                                                                        |
| `expo export --platform android`       | Hermes bundle (3.7 MB) incl. Cairo and icon fonts                                                            |
| `expo prebuild --platform android`     | succeeds; manifest has `supportsRtl`, `ar`/`en` locales, Arabic app name, correct package id                 |
| Clean-room check                       | zip extracted, `npm install`, tests, typecheck, lint repeated                                                |
| Emulator run (Pixel API 35, Expo Go)   | onboarding → setup → dashboard render in RTL; startup bugs fixed (placeholder root route, partial migration) |

What the 126 mobile tests cover: migrations (incl. rollback), DB constraints, transactions (validation, CRUD, soft delete,
search/filter/sort/paging, SQL-injection and LIKE-wildcard safety), balances (transfers keep totals, edits, deletes, large
values, currencies), dashboard and reports (month boundaries, leap February, salary-day cycles, comparisons), budgets over
time, backup/restore (round trip, tamper, rollback), CSV, onboarding atomicity, currency change (re-denomination, rounding, rollback), keypad, calendar, labels, error messages.

## NOT verified (read this)

| Item                                                                          | Why it matters                                                                                |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Rendering on a real phone                                                     | Only the emulator was tested; real-device layout, RTL mirroring, fonts and touch need a check |
| Native pieces: `expo-sqlite` adapter, file share and pick, splash, RTL reload | Thin glue; SQLite and splash were exercised on the emulator, sharing/picking were not         |
| Rendered-component and navigation tests                                       | Not written (would need jest-expo and React Native Testing Library)                           |
| Accessibility audit with TalkBack                                             | Labels, roles and live regions were added; never tested with a screen reader                  |
| Performance with thousands of rows                                            | Indexed and paged by design; not measured                                                     |
| Expo Go compatibility with SDK 58                                             | The store build may lag; use the CLI flow or a development build                              |
| Release build and Play Store upload                                           | No build was produced                                                                         |

## Known issues and limits

| Item                                   | Detail                                                                      |
| -------------------------------------- | --------------------------------------------------------------------------- |
| `npm audit`                            | 3 moderate findings, transitive through Expo build tooling; not force-fixed |
| Two TypeScript versions                | Expo pins 6.0 for mobile; root and API use 5.9                              |
| Backups are not encrypted              | Stated in the UI; encryption is a v1.1 item                                 |
| Currency cannot be changed after setup | Reset data to change (D-021)                                                |
| No refunds, pending, recurring, goals  | Deliberately out of the MVP (see DECISIONS.md)                              |
| Android package id is a placeholder    | A-002                                                                       |
| Backend has no features                | A-001                                                                       |

## Next milestone

1. Run the RELEASE.md device checklist on a real Android phone, in Arabic and English.
2. Fix whatever the phone shows (expect layout and RTL polish).
3. Decide A-001/A-002/A-003, then plan Phase 5 or the first store release.
