This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation

This app is a shell, not Expo Router. `App.tsx` shows the native auth screens (`src/screens/AuthNavigator.tsx`: login, register, invited, check email) or the current web app in a WebView (`src/screens/AppWebView.tsx`). Do not add `src/app/` routes.

## Structure (`src/`)

| Folder | What goes there |
|---|---|
| `ui/` | Primitives with no Luma knowledge (Button, TextField, Checkbox, Card, Screen, icons). Built only from `theme`. |
| `components/` | Luma pieces built from `ui/` (logo, Google section, terms, auth layout). |
| `screens/` | One file per screen, plus the navigator. |
| `hooks/` | State + side effects shared by screens (`use-google-auth`, `use-public-config`). |
| `api/` | Talks to the API: `client.ts` unwraps `{ success, data }` and throws `ApiError` with its `code`. Screens never call `fetch`. |
| `lib/` | Pure helpers and storage (config, urls, session, cookies, validation, native Google wrapper). Tests live next to them (`*.test.ts`). |
| `theme/` | Names the shared tokens (`/shared/brand/tokens.ts`, same values as the web) for the screens, plus spacing and font sizes. Change a color in `tokens.ts` (and the web's `index.css`, a test checks they match), never here. No raw colors elsewhere. |
| `copy/` | Every visible string. Screens never inline text. |

Native modules that Expo Go lacks (cookie manager, Google Sign-In) are loaded only if `TurboModuleRegistry.get(...)` finds them, so the app still opens in Expo Go.

## Google Sign-In

`@react-native-google-signin/google-signin` (free "Original" module). The ID token is requested with `webClientId` = the API's `GOOGLE_GCP_CLIENT_ID` (read from `/api/public/config`), so the API verifies it unchanged. Needs a development build. In Google Cloud (same project): an Android OAuth client per signing SHA-1 (`eas credentials`, plus Play App Signing), and for iOS an iOS client whose reversed id goes in `GOOGLE_IOS_URL_SCHEME` (build time, `app.config.js`) and its id in `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`.

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
