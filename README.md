# ميزان (Mizan)

Arabic-first, offline-first personal finance app for tracking expenses, income, budgets, and spending insights.

## Stack

- **Mobile**: Expo + React Native + TypeScript, Expo Router, Expo SQLite
- **Backend foundation**: Node.js + Express.js + TypeScript (modular monolith, v1 API scaffold)
- **Shared**: `@mizan/shared` — money/date utilities, Zod schemas, currency/category metadata

## Repository layout

```text
apps/
  mobile/   # Expo app (Android-first)
  api/      # Express API foundation
packages/
  shared/   # Shared domain primitives and contracts
docs/       # Architecture, schema, API, decisions
```

## Prerequisites

- Node.js >= 22 (tested with Node 26)
- npm >= 10
- For Android builds/devices: Android SDK + emulator or device (not required for unit tests)

### Android SDK (user-level)

If SDK is missing, install command line tools under `~/Android/Sdk`, then:

```bash
export ANDROID_HOME="$HOME/Android/Sdk"
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH"
sdkmanager --licenses
sdkmanager "platform-tools" "platforms;android-35" "build-tools;35.0.0"
```

## Setup

```bash
npm install
```

## Development

```bash
# Mobile (Expo dev server)
npm run mobile

# Android
npm run mobile:android

# API (dev)
npm run api
```

## Quality checks

```bash
npm test          # all workspace tests
npm run typecheck # all workspace typechecks
npm run lint      # lint (where configured)
```

## Key principles

- **Money as integer minor units** (`amountMinor` + currency `exponent`) — no floating point.
- **Local-first**: SQLite is the source of truth on device; app works offline.
- **Arabic-first / RTL-native** UI.
- **Soft deletes** with `deletedAt/version/syncStatus` for future sync.

## Documentation

- [`PROJECT_PLAN.md`](PROJECT_PLAN.md)
- [`ARCHITECTURE.md`](ARCHITECTURE.md)
- [`DATABASE_SCHEMA.md`](DATABASE_SCHEMA.md)
- [`API_SPEC.md`](API_SPEC.md)
- [`DECISIONS.md`](DECISIONS.md)

## Status

MVP in active implementation. See `PROJECT_PLAN.md` for current phase and test status.
