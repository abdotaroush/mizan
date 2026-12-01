# Mizan (ميزان)

[العربية](README.md) · [Project plan](docs/PROJECT_PLAN.md) · [Architecture](docs/ARCHITECTURE.md)

Arabic-first, RTL-native personal expense tracker for Android (iOS later). **Local-first:** your data lives in a SQLite
database on the phone; no account and no network are needed.

> **Status:** the MVP is implemented and tested (195 automated tests), and it runs on an Android emulator. It has **not
> yet been run on a real device**. See [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md) for exactly what is verified and what
> is not.

## What the app does

| Area       | Features                                                                                                                                |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Fast entry | In-app keypad, last-used category and account remembered, expense / income / transfer, custom date picker                               |
| Dashboard  | Remaining budget, safe daily allowance, income, expenses, balance, category breakdown, daily chart, comparison with the previous period |
| History    | Search, filters, sorting, grouping by day, edit and delete                                                                              |
| Budgets    | Monthly and per-category budgets, warnings, history; month cycle can start on any day (e.g. salary day)                                 |
| Reports    | Period navigation, income vs expenses, categories, daily and weekly spending, averages, budget performance                              |
| Data       | Accounts, custom categories, CSV export, JSON backup and restore, delete-all                                                            |
| Currency   | Pick the currency at setup and change it later from Settings without exchange rates; amounts are re-denominated and rounded if needed   |
| Look       | Light and dark themes, Cairo Arabic typeface, Western or Arabic-Indic digits                                                            |

## Repository layout

| Path              | Purpose                                                                                      |
| ----------------- | -------------------------------------------------------------------------------------------- |
| `apps/mobile`     | Expo SDK 58 + React Native + TypeScript + Expo Router. Screens, UI, SQLite data layer, tests |
| `apps/api`        | Express 5 + TypeScript API foundation (`/api/v1/health` only; no auth or sync yet)           |
| `packages/shared` | Pure logic shared across the apps: money, currencies, dates, budget maths                    |
| `docs`            | Architecture, decisions, schema, API spec, plan, tooling record, release guide               |

## Setup (Zorin OS 18.1 / Ubuntu-based) — NOT yet verified on your machine

Everything below was verified in a Linux sandbox (Node 22.23.5) except the Android steps: the sandbox has no Android SDK,
emulator, or device, so those follow the standard path but are untested.

1. System tools: `sudo apt update && sudo apt install -y git openjdk-17-jdk`
2. **Node.js 22.13 or newer (22 LTS recommended).** Expo SDK 58 and React Native 0.88 refuse older versions, and the
   `nodejs` package from apt is usually too old. Install nvm following its README at https://github.com/nvm-sh/nvm
   (read the install script before running it), then `nvm install 22`.
3. Android: install Android Studio from https://developer.android.com/studio, open it once so it downloads the SDK, then
   add to `~/.bashrc`: `export ANDROID_HOME=$HOME/Android/Sdk` and `export PATH=$PATH:$ANDROID_HOME/platform-tools`.
   For a physical phone, enable Developer options, then USB debugging.
4. Linux file watchers (Metro crashes with `ENOSPC` otherwise):
   `echo fs.inotify.max_user_watches=524288 | sudo tee -a /etc/sysctl.conf && sudo sysctl -p`
5. Project:
   ```bash
   npm install
   npm run doctor      # checks Node, Android SDK, adb, devices, watchers, port 8081
   npm test
   ```
6. API (binds to 127.0.0.1 only): `cp apps/api/.env.example apps/api/.env && npm run dev -w @mizan/api`
7. Mobile app, from `apps/mobile`, with an emulator running or a phone connected over USB:
   `npx expo start --android`
8. Browser preview (optional): `npx expo start --web`. Data is stored in browser storage; this is a
   convenience target, not a replacement for the phone app.

## Troubleshooting

| Symptom                                                | Cause and fix                                                                                                                                                                                                                     |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm install` fails with `EBADENGINE`                  | Node is too old. Use Node 22.13+ (step 2)                                                                                                                                                                                         |
| "Project is incompatible with this version of Expo Go" | The Play Store Expo Go may be older than SDK 58. Use step 7 with an emulator or USB phone so the Expo CLI installs the matching Expo Go, or build a development build with `npx expo run:android` (needs the JDK and Android SDK) |
| `ENOSPC: System limit for number of file watchers`     | Step 4                                                                                                                                                                                                                            |
| `adb` not found / no devices                           | Step 3; run `adb devices` and accept the prompt on the phone                                                                                                                                                                      |
| Phone cannot reach the dev server                      | Phone and computer must share a Wi-Fi network, or use USB so adb forwards the port                                                                                                                                                |
| Port 8081 in use                                       | Stop the other Metro process or run `npx expo start --android --port 8082`                                                                                                                                                        |

When reporting a problem, include the output of `npm run doctor` and the first error lines from the terminal.

## Quality gates

`npm test` · `npm run typecheck` · `npm run lint` · `npm run format:check`

## Secrets

Never commit `.env` files. Only `apps/api/.env.example` (placeholders) is tracked. The mobile app must never contain
server secrets.
