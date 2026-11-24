# Project plan

**Current phase:** Phase 1 complete (foundation). Phase 0 ran in a sandbox, not on the owner's Zorin machine.
Parts of Phase 3 (financial core) were pulled forward because they are pure logic with no UI dependency.

## Status by phase

| Phase                          | Status              | Notes                                                                                   |
| ------------------------------ | ------------------- | --------------------------------------------------------------------------------------- |
| 0 Environment and skills       | Done (sandbox only) | See TOOLING.md. Owner's machine not inspected                                           |
| 1 Architecture and foundation  | Done                | Monorepo, TS, lint, format, git, docs, API skeleton, Expo app skeleton                  |
| 2 Design system and navigation | Not started         | Next. Will read the frontend-design skill first                                         |
| 3 Local database               | Partial             | Money, dates, budget maths done and tested. Schema is designed only. No SQLite code yet |
| 4 Core MVP                     | Not started         |                                                                                         |
| 5 Backend                      | Partial             | Express foundation only. No auth, no database                                           |
| 6 Integration and hardening    | Not started         |                                                                                         |
| 7 Release                      | Not started         |                                                                                         |

## Verification log (run in the sandbox, Node 22.23.5)

| Check                            | Result                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------ |
| `npm test`                       | 56 passing: shared 43 (money 24, dates 14, budget 5), API 13                         |
| `npm run typecheck`              | exit 0 (shared, API, mobile)                                                         |
| `npm run lint`                   | clean                                                                                |
| `npm run format:check`           | clean                                                                                |
| `expo export --platform android` | Hermes bundle produced; confirms Metro resolves `@mizan/shared` in the monorepo      |
| `expo-doctor`                    | 18 of 20 checks passed; the 2 that failed need the Expo cloud API (unreachable here) |

## Known issues and limits

| Item                                | Detail                                                                                                                                       |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Nothing run on a device or emulator | A compiling bundle is not proof the app launches                                                                                             |
| `npm audit`                         | 3 moderate findings, all transitive: expo -> @expo/fingerprint -> minimatch (build tooling). Not force-fixed; fixing needs a breaking change |
| Two TypeScript versions             | Expo pins 6.0 for mobile; root and API use 5.9                                                                                               |
| RTL                                 | Automatic only when the device language is Arabic. Forcing RTL is Phase 2                                                                    |
| Shared package                      | Consumed as TypeScript source. The API's production build will need bundling (Phase 5)                                                       |
| Expo Go and SDK 58                  | The store version of Expo Go may lag SDK 58 (released 2026-10-15). Unverified for the owner's phone; see README troubleshooting              |
| Node requirement                    | SDK 58 needs Node 22.13+; enforced by `engines` and `engine-strict` in the repo                                                              |
| Environment check                   | `npm run doctor` added; verified in the sandbox only (it correctly reports no Android SDK there)                                             |
| Android package id                  | Placeholder `com.mizan.expenses` (A-002)                                                                                                     |

## Next milestone: Phase 2

Design tokens (light/dark), Arabic typography, RTL forcing and verification, base components, typed navigation shell with
tabs and the Add Expense route, empty/loading/error states.
