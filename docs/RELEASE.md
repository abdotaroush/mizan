# Release guide

**Nothing in this file has been executed.** No release build was produced in the sandbox (it has no Android SDK, no JDK
for Gradle, and no Expo account). Treat the commands as the standard path and fix what the first real run shows.

## 1. Device test checklist (do this before any release)

Run on a real Android phone, once with the phone language set to Arabic and once to English.

| #   | Check                          | Expected                                                                             |
| --- | ------------------------------ | ------------------------------------------------------------------------------------ |
| 1   | First launch                   | Onboarding appears; layout is right-to-left; Arabic text uses Cairo with no clipping |
| 2   | Finish onboarding              | Dashboard opens; tab order starts from the right                                     |
| 3   | Add an expense                 | Amount typed on the keypad, one category tap, save; takes about 5 seconds            |
| 4   | Add income and a transfer      | Balance changes correctly; transfer does not change income or expense                |
| 5   | Date picker                    | Opens, switches months, Saturday-first weeks, selecting a day works                  |
| 6   | Edit and delete                | Totals on the dashboard update immediately                                           |
| 7   | History                        | Search, filters, sort, day headings; scrolling loads more                            |
| 8   | Budgets                        | Set overall and category budgets; warning at 80%, over at 100%+                      |
| 9   | Reports                        | Period arrows, charts render, nothing overflows the screen                           |
| 10  | Dark mode                      | Follows the system setting and the in-app override                                   |
| 11  | Airplane mode                  | Everything above works with no network                                               |
| 12  | Kill and reopen                | All data is still there                                                              |
| 13  | CSV export                     | Share sheet opens; the file opens in a spreadsheet with correct Arabic               |
| 14  | Backup then restore            | After "delete all data", restore brings everything back                              |
| 15  | Large system font and TalkBack | Text scales without clipping; controls have spoken labels                            |

## 2. Before the first store upload

| Item            | Action                                                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Package id      | `com.mizan.expenses` is a placeholder (A-002). Choose the final id in `apps/mobile/app.json` first; it cannot change after publishing                         |
| Version         | Edit `expo.version` in `app.json`. `eas.json` auto-increments the Android version code for production builds                                                  |
| Privacy         | Data stays on the device and no network calls are made. Say so in the store listing and the Data Safety form; Google Play still asks for a privacy policy URL |
| Icon and splash | Generated mark in `apps/mobile/assets`; replace with final artwork if desired                                                                                 |
| Secrets         | The mobile app uses none. Never commit keystores (`*.jks`, `*.keystore` are git-ignored)                                                                      |

## 3. Building

### Option A: EAS cloud build (needs a free Expo account)

```bash
cd apps/mobile
npx eas-cli login
npx eas-cli build --platform android --profile preview      # installable APK for testing
npx eas-cli build --platform android --profile production   # AAB for Google Play
```

EAS creates and stores the signing key. Download and back up the credentials with `npx eas-cli credentials`.

### Option B: local build (needs JDK 17 and the Android SDK, see README setup)

```bash
cd apps/mobile
npx expo prebuild --platform android      # generates ./android (git-ignored)
npx expo run:android --variant release
```

`prebuild` also rewrites the `android` and `ios` scripts in `apps/mobile/package.json` to `expo run:*`. Restore them to
`expo start --android` / `expo start --ios` if you want the Expo Go flow back.

## 4. Environments

The mobile app has a single environment and no configuration. The API reads `apps/api/.env` (see `.env.example`) and binds
to 127.0.0.1 by default; do not expose it publicly until authentication exists.
