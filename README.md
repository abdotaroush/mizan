# Mizan (ميزان)

Arabic-first, RTL-native personal expense tracker. Android first, iOS later.
Mobile-first and **local-first**: the phone's SQLite database is the source of truth.

> Status: **Phase 1 complete (foundation).** See [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md) for exactly what is
> implemented, what is partial, and what is only planned. No end-user features exist yet.

## Repository layout

| Path              | Purpose                                                                                |
| ----------------- | -------------------------------------------------------------------------------------- |
| `apps/mobile`     | Expo (SDK 58) + React Native + TypeScript + Expo Router. Placeholder screen only.      |
| `apps/api`        | Express 5 + TypeScript REST API foundation (`/api/v1/health` only).                    |
| `packages/shared` | Pure, dependency-free logic used by both apps: money, currencies, dates, budget maths. |
| `docs`            | Architecture, decisions, schema design, API spec, tooling record, plan.                |

## Setup (Zorin OS 18.1 / Ubuntu-based) — NOT yet verified on your machine

All commands in this README were verified in a Linux sandbox (Node 22.23.5). The Android steps below could not be
tested there (no Android SDK, emulator, or device), so treat them as the standard path, not a guarantee.

1. System tools: `sudo apt update && sudo apt install -y git openjdk-17-jdk`
2. Node.js 22 LTS. Install nvm following its README at https://github.com/nvm-sh/nvm (download and read the install
   script before running it), then `nvm install 22`.
3. Android: install Android Studio from https://developer.android.com/studio (it provides the SDK and emulator), then add
   to `~/.bashrc`:
   `export ANDROID_HOME=$HOME/Android/Sdk` and `export PATH=$PATH:$ANDROID_HOME/platform-tools`.
   For a physical phone, enable Developer options, then USB debugging.
4. Project:
   ```bash
   npm install
   npm test            # all workspaces
   npm run typecheck
   npm run lint
   ```
5. Run the API (binds to 127.0.0.1 only): `cp apps/api/.env.example apps/api/.env && npm run dev -w @mizan/api`
6. Run the mobile app: `npm run android -w @mizan/mobile`

## Quality gates

`npm test` · `npm run typecheck` · `npm run lint` · `npm run format:check`

## Secrets

Never commit `.env` files. Only `apps/api/.env.example` (placeholders) is tracked. The mobile app must never contain
server secrets.
