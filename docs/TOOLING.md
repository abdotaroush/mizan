# Tooling and skills record

Environment where Phase 0/1 ran: a Linux sandbox (x86_64), Node 22.23.5, git 2.43, Python 3.12, npm registry reachable.
This is **not** the owner's Zorin OS machine. Not available here: Android SDK, adb, emulator, physical device, Expo
cloud API (exp.host unreachable).

## Selected tools

| Tool                                                        | Purpose                  | Verified how                                              |
| ----------------------------------------------------------- | ------------------------ | --------------------------------------------------------- |
| npm workspaces                                              | Monorepo                 | `npm install`, workspace scripts run                      |
| TypeScript 5.9 (root) / 6.0 (mobile, per Expo)              | Typing                   | `npm run typecheck` exit 0                                |
| Vitest                                                      | Unit tests (shared, API) | 56 tests passing                                          |
| Supertest                                                   | HTTP-level API tests     | in API suite                                              |
| ESLint (flat config, typescript-eslint) + Prettier          | Lint / format            | both clean                                                |
| Expo SDK 58 / Expo Router / expo-sqlite / expo-localization | Mobile app foundation    | `expo export --platform android` produced a Hermes bundle |
| Express 5, zod 4, helmet, cors, express-rate-limit, pino    | API foundation           | API test suite                                            |

## Skills

Inspected the skills available to the assistant: docx, pdf, pptx, xlsx, product-self-knowledge, frontend-design,
file-reading, pdf-reading, docs, skill-creator and others. Relevant to this project: **frontend-design** (to be read and
used in Phase 2 for the design system). There are no Expo/React Native, Express or SQLite skills available, and none were
installed. No third-party skill or remote script was executed.
