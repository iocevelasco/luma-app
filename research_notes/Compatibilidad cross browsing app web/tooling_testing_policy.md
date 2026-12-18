# Tooling, process and testing strategy to prevent cross-browser regressions (React/Vite SPA, Dec 2026)

Repo facts checked locally (18 Dec 2026): `packages/web` pins `vite ^6.0.0` (installed 6.0.0), `tailwindcss ^4.1.9`, `typescript ^5.6.3`, `eslint ^9.17.0`; root `@playwright/test ^1.59.1`. `packages/web/tsconfig.json` has `"target": "ES2020"`, `"lib": ["ES2020","DOM","DOM.Iterable"]`. No `browserslist` field or `.browserslistrc` exists. `vite.config` sets no `build.target` and has no `@vitejs/plugin-legacy`. `playwright.config` has a single project `{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }` (no mobile emulation). Root `eslint.config.js` has no `compat`/`baseline` plugin. No Sentry dependency.

## 1. Browser support policy: how to define it and which versions real traffic justifies

### Takeaway
For this stack, the floor is already set by Tailwind v4: Safari/iOS 16.4, Chrome 111, Firefox 128. A sensible written policy is "Baseline widely available + iOS/Safari >= 16.4 + Chrome/Android >= 111 + Samsung Internet >= 22." StatCounter data for November 2026 shows that the iOS share below 16.4 is small (the top listed versions are iOS 26/27, plus an "18.7" bucket that is partly misreported iOS 26). In Venezuela the mobile market is about 92% Android and about 92% Chrome.

### Cited Findings
- Tailwind CSS v4.0 core functionality depends on Chrome 111 (Mar 2023), Safari 16.4 (Mar 2023) and Firefox 128 (Jul 2024). It also ships utilities for newer, limited-support features (e.g. `field-sizing: content`, `@starting-style`, `text-wrap: balance`), and it is up to the developer not to use them. — [Tailwind compatibility](https://tailwindcss.com/docs/compatibility)
- Baseline "widely available" = supported by all core browsers for at least 30 months; "newly available" = less than 30 months; a year (e.g. `2023`) = features that became Baseline by that year. Data comes from the `web-features` npm package. — [eslint/css use-baseline docs](https://raw.githubusercontent.com/eslint/css/main/docs/rules/use-baseline.md)
- Vite (current major, docs at vite.dev) defaults `build.target` to `'baseline-widely-available'`, pinned per major release to a date (2026-01-01 for the current major), which maps to `['chrome111','edge111','firefox114','safari16.4','ios16.4']`. — [Vite build options](https://vite.dev/config/build-options)
- Vite 6 (the version this repo uses) defaults `build.target` to `'modules'` = `['es2020','edge88','firefox78','chrome87','safari14']`, and `cssTarget` = same as `build.target`. That is older than what Tailwind v4 needs, so the CSS floor (Safari 16.4) is higher than the JS floor. — [Vite 6 build options](https://v6.vite.dev/config/build-options)
- eslint-plugin-compat reads targets from browserslist. With no config it falls back to `"> 0.5%, last 2 versions, Firefox ESR, not dead"`. — [eslint-plugin-compat README](https://github.com/amilajack/eslint-plugin-compat)
- **Venezuela, mobile OS, Nov 2026:** Android 92.25%, iOS 7.75%. — [StatCounter VE mobile OS](https://gs.statcounter.com/os-market-share/mobile/venezuela)
- **Venezuela, mobile browser, Nov 2026:** Chrome 91.97%, Safari 6.3%, Samsung Internet 1.03%, Opera 0.36%, Firefox 0.15%, Brave 0.05%. — [StatCounter VE mobile browser](https://gs.statcounter.com/browser-market-share/mobile/venezuela)
- **Venezuela, iOS versions, Nov 2026:** iOS 27.2 27.64%, iOS 26.6 24.04%, iOS 27.0 19.31%, "iOS 18.7" 10.23%, iOS 26.5 6.11%, iOS 26.7 2.24% (about 89.6% listed). — [StatCounter VE iOS versions](https://gs.statcounter.com/ios-version-market-share/mobile/venezuela)
- **Spain, mobile OS, Nov 2026:** Android 71.51%, iOS 28.48%. — [StatCounter ES mobile OS](https://gs.statcounter.com/os-market-share/mobile/spain)
- **Spain, iOS versions, Nov 2026:** iOS 26.6 30.31%, iOS 27.2 22.18%, iOS 27.0 16.97%, iOS 26.5 8.09%, "iOS 18.7" 6.76%, iOS 26.3 1.85% (about 86% listed). — [StatCounter ES iOS versions](https://gs.statcounter.com/ios-version-market-share/mobile/spain)
- StatCounter notes that Safari's anti-fingerprinting changes caused some iOS 26 versions to be reported as 18.x (26.2 as 18.7, 26.1 as 18.6), and that it applied a correction patch on 19 Jan 2026. The "18.7" bucket is therefore partly iOS 26. — [StatCounter ES iOS](https://gs.statcounter.com/ios-version-market-share/mobile/spain), [StatCounter VE iOS](https://gs.statcounter.com/ios-version-market-share/mobile/venezuela)

### Inferences
- Recommended `browserslist`, in `packages/web/package.json` (and landing) so every tool reads the same source:
  ```json
  "browserslist": {
    "production": [
      "baseline widely available",
      "ios_saf >= 16.4",
      "safari >= 16.4",
      "chrome >= 111",
      "and_chr >= 111",
      "samsung >= 22",
      "firefox >= 128",
      "not dead"
    ]
  }
  ```
  An alternative is the simpler `"defaults and supports es6-module"`, but it is not tied to the Tailwind floor and drifts over time. Verify that the `baseline widely available` query is supported by the installed browserslist version (`npx browserslist` prints the resolved list). If not, drop that line; the explicit floors are enough. The Samsung version (22 ≈ Chromium 111) is my inference from the Chromium mapping and is not verified against a source.
- Venezuela is about 92% Chrome on Android, but the mid/low-end devices there are the bigger risk for performance and old WebView versions (in-app browsers from WhatsApp/Instagram). In Spain, iOS is about 28%, so Safari bugs hit about 1 in 4 Spanish mobile users.
- The listed iOS versions (26.x/27.x plus 18.7) cover about 86–90%. The unlisted remainder (about 10–14%) includes older iOS versions, but StatCounter does not show how much of it is below 16.4. Use Luma's own telemetry (Section 3) to confirm before raising the floor.
- Making `build.target` explicit in Vite 6 (`['es2022','chrome111','safari16.4','ios16.4','firefox128','edge111']`, or upgrading Vite and using `'baseline-widely-available'`) aligns the JS output with the CSS floor Tailwind already imposes.

### Gaps
- I did not find Chrome Android version distribution or Android OS version share for Venezuela/Spain (StatCounter has no per-Chrome-version mobile table that I fetched). Android WebView/in-app browser share is also not available.
- I did not fetch LatAm-wide aggregates.
- The StatCounter numbers were read by a summarizing fetch tool. Spot-check them in a browser before quoting them in a final document.

## 2. Static analysis: ESLint, CSS linting, Lightning CSS, TypeScript `lib`

### Takeaway
Use three cheap guards: (1) `eslint-plugin-compat` or the newer `eslint-plugin-baseline-js` for JS/Web APIs, (2) `@eslint/css` `use-baseline` for any hand-written CSS, and (3) a TypeScript `lib` capped at the target ES version. None of them catches everything: they miss runtime-only issues such as `new Date('2026-08-13 10:00')` and missing identifiers behind `?.`. Tailwind's own Lightning CSS pass does not reliably honor your browserslist or Vite config.

### Cited Findings
- **eslint-plugin-compat**: flat config is `import compat from "eslint-plugin-compat"; export default [compat.configs["flat/recommended"]];`. It primarily checks Web APIs. Linting ES APIs is experimental and off by default (`settings.lintAllEsApis: true`). Feature-detected code (`if (fetch) {}`) is not reported by default. Polyfilled APIs are declared in `settings.polyfills` (e.g. `"Promise"`, `"fetch"`, `"Array.prototype.push"`). By default it uses the `production` browserslist env. The README does not mention TypeScript. — [eslint-plugin-compat](https://github.com/amilajack/eslint-plugin-compat)
- **eslint-plugin-baseline-js**: flags JS syntax and Web APIs outside a Baseline target, using web-features data. It delegates syntax checks to `eslint-plugin-es-x`. Flat config uses `"baseline-js/use-baseline": ["error", { available: "widely" }]`, or a preset `baselineJs.configs.recommended({ available: "widely", level: "warn" })`. Options: `available` (`widely`/`newly`/year), `ignoreFeatures` (IDs or regex), and `ignoreNodeTypes`. Type-aware checks such as `Set.prototype.difference()` need the `recommended-ts` setup with `@typescript-eslint/parser`. It is pre-1.0 ("behavior and options may change"), coverage of web-features is partial, it requires ESLint >= 9.29 and < 11, and a guarded `x ?? 0` read can still warn. — [eslint-plugin-baseline-js](https://github.com/3ru/eslint-plugin-baseline-js)
- **@eslint/css `use-baseline`**: warns on CSS properties, at-rules, media conditions, identifier values, functions, units and selectors that are not Baseline widely available, unless they are wrapped in `@supports`. Options: `available` plus `allowAtRules`, `allowFunctions`, `allowMediaConditions`, `allowProperties`, `allowPropertyValues`, `allowSelectors`, `allowUnits`. Config uses `language: "css/css"`. — [use-baseline docs](https://raw.githubusercontent.com/eslint/css/main/docs/rules/use-baseline.md), [eslint/css](https://github.com/eslint/css)
- @eslint/css documents that Tailwind syntax can be parsed by installing `tailwind-csstree` and setting `languageOptions.customSyntax` to `tailwind4`. The docs do not say how `use-baseline` behaves on `@theme`/`@apply`. — [eslint/css](https://github.com/eslint/css)
- **Lightning CSS / Tailwind v4**: Tailwind uses Lightning CSS to flatten nesting and add vendor prefixes, but the compatibility page does not mention browserslist. — [Tailwind compatibility](https://tailwindcss.com/docs/compatibility)
- A Tailwind discussion reports that the Tailwind Vite plugin's "optimize" step does not adopt Vite's Lightning CSS config. — [tailwindcss discussion #19530](https://github.com/tailwindlabs/tailwindcss/discussions/19530)
- An older issue (v4 beta, `@tailwindcss/postcss`) reported that `.browserslistrc`/package.json targets did not take effect. — [tailwindcss issue #15160](https://github.com/tailwindlabs/tailwindcss/issues/15160)
- A discussion reports that mask utilities lack `-webkit-` prefixes for Chrome < 120. — [tailwindcss discussion #19164](https://github.com/tailwindlabs/tailwindcss/discussions/19164)
- Lightning CSS itself reads targets from the `BROWSERSLIST` env var or the nearest browserslist config. — [lightningcss transpilation](https://lightningcss.dev/transpilation.html) (via search summary)
- In the current Vite, `build.cssMinify` defaults to `'lightningcss'`, and `cssTarget` defaults to `build.target`. — [Vite build options](https://vite.dev/config/build-options)
- In Vite 6, `cssMinify` defaults to the same value as `build.minify` (esbuild). — [Vite 6 build options](https://v6.vite.dev/config/build-options)

### Inferences
- Suggested `eslint.config.js` additions (scoped to `packages/web/src` and `packages/landing/src`):
  ```js
  import compat from 'eslint-plugin-compat';
  import css from '@eslint/css';
  import { tailwind4 } from 'tailwind-csstree';

  export default [
    // ...existing config
    { ...compat.configs['flat/recommended'],
      files: ['packages/{web,landing}/src/**/*.{ts,tsx}'],
      settings: { polyfills: [], lintAllEsApis: true } },
    { files: ['packages/{web,landing}/src/**/*.css'],
      plugins: { css }, language: 'css/css',
      languageOptions: { customSyntax: tailwind4, tolerant: true },
      rules: { 'css/use-baseline': ['warn', { available: 'widely', allowUnits: ['dvh','svh'] }] } },
  ];
  ```
  Start as `warn`, triage the findings, then switch to `error`. `eslint-plugin-baseline-js` is the more modern option (it covers syntax plus APIs and is type-aware), but it is pre-1.0. Pilot it alongside compat rather than replacing compat.
- Neither plugin catches CLAUDE.md's two documented traps (a bare global like `requestIdleCallback?.()` throwing `ReferenceError`, and the Safari `Date` parsing). Keep a project-specific `no-restricted-globals` / `no-restricted-syntax` rule for those. Examples: forbid a bare `requestIdleCallback`, `structuredClone`, or `Temporal` identifier, and forbid `new Date(<string literal containing a space>)` via a selector `NewExpression[callee.name='Date'] > Literal[value=/\d \d/]`. That turns the prose rule into a grep-like check, which CLAUDE.md explicitly asks for.
- TypeScript `lib` as a guard: the repo already has `lib: ["ES2020", ...]`. This prevents ES2021+ built-ins (`Array.prototype.at`, `Object.hasOwn`, `structuredClone` types come via DOM lib though) from type-checking. Raising it to `ES2022` matches Safari 16.4 / Chrome 111 (my inference: both shipped ES2022 features such as `.at()`, `Object.hasOwn`, class fields). Do not raise it to `ES2023`/`ESNext` without checking. The `DOM` lib is not version-capped, so DOM APIs (e.g. `requestIdleCallback`, `Navigator.share`) are always typed. `lib` guards ES built-ins only, not Web APIs, which is why eslint-plugin-compat is still needed.
- Because Tailwind's optimize pass may ignore targets, verify the built CSS directly. After `pnpm build`, grep `dist/assets/*.css` for features above the floor (e.g. `@starting-style`, `field-sizing`, `text-wrap`, `color-mix(` is fine at 16.4). A one-line CI check is cheap. Using `-webkit-` mask utilities requires a manual prefix (discussion #19164).
- Stylelint (`stylelint-no-unsupported-browser-features`) is redundant with `@eslint/css use-baseline` for a Tailwind project with little hand-written CSS. I did not fetch its docs, so its current status is unverified.

### Gaps
- I could not confirm from primary Tailwind docs whether `@tailwindcss/vite` 4.1.x reads browserslist; the evidence is discussions/issues only.
- The npm page for eslint-plugin-baseline-js returned 403. Version and maintenance cadence are unverified beyond the GitHub README.
- I did not verify the exact behavior of eslint-plugin-compat with TypeScript type info (the README is silent). Community knowledge says it works on TS files via `@typescript-eslint/parser` but only on syntax (no type info), so `arr.at()` on a typed array may be missed. This is not verified here.

## 3. Runtime: error monitoring, UA capture, "browser not supported" banner

### Takeaway
Sentry's free Developer plan (5,000 errors/month, 1 user, 30-day retention) is enough for a small team and gives browser/OS breakdowns out of the box. The zero-cost alternative is a ~30-line `window.onerror` + `unhandledrejection` beacon to Luma's own API, which also fits the existing "only `@luma/shared` types, errors go through our API" architecture.

### Cited Findings
- Sentry Developer (free) plan: 5,000 errors/month (overage billed from $0.000363 each), one user, 30-day lookback. It includes error monitoring and tracing, email alerts, Release Health, 50 Session Replays, and 5 GB logs. API access and third-party integrations are not included. Team plan: $29/month monthly or $26/month annually. — [Sentry pricing](https://sentry.io/pricing/)
- Safari anti-fingerprinting makes iOS 26 report itself as 18.x in UA-derived data. — [StatCounter](https://gs.statcounter.com/ios-version-market-share/mobile/spain)

### Inferences
- Minimal own beacon (send to a new `POST /api/public/client-errors`, rate-limited, no PII; store UA, URL path without query, app version from `packages/web/package.json`):
  ```ts
  // src/lib/error-beacon.ts — runs before React mounts
  const send = (kind: string, message: string, stack?: string) => {
    const body = JSON.stringify({ kind, message: message.slice(0, 500), stack: stack?.slice(0, 2000),
      path: location.pathname, ua: navigator.userAgent, v: import.meta.env.VITE_APP_VERSION });
    if (typeof navigator.sendBeacon === 'function') navigator.sendBeacon('/api/public/client-errors', body);
    else void fetch('/api/public/client-errors', { method: 'POST', body, keepalive: true });
  };
  window.addEventListener('error', (e) => send('error', e.message, e.error?.stack));
  window.addEventListener('unhandledrejection', (e) => send('rejection', String(e.reason?.message ?? e.reason), e.reason?.stack));
  ```
  Parse UA server-side (e.g. `ua-parser-js` or `bowser`) into browser/OS buckets. Because iOS 26 Safari's UA is frozen, prefer feature-based buckets ("supports X") over trusting the version. A new endpoint/model needs approval per CLAUDE.md ("No inventes entidades"), and needs privacy-policy review because the UA is a personal-ish datum.
- A React error boundary should also call `send` so render errors are captured (React 19 `createRoot(..., { onUncaughtError, onCaughtError })` hooks are the natural place; this is from React 19 API knowledge, not fetched here).
- "Browser not supported" banner: put a tiny inline, non-module `<script>` in `index.html` that runs before the module bundle. Feature-detect the floor (e.g. `CSS.supports('color', 'color-mix(in srgb, red, blue)')` and `typeof Array.prototype.at === 'function'` and `'noModule' in HTMLScriptElement.prototype`). On failure, unhide a static `<div>` with a plain message. It must be static HTML (i18n can't load if the bundle fails), so ship it in es-ES with a short pt line. Never use UA sniffing (CLAUDE.md forbids it). It complements the beacon: modules that fail to parse never run `onerror` handlers registered inside the bundle, which is why the detection must be inline.
- GlitchTip (self-hostable, Sentry-SDK-compatible) is an option on the existing Coolify VPS. I did not verify its current version, resource needs or pricing in this session.

### Gaps
- I did not fetch GlitchTip, Highlight, PostHog or Bugsnag docs for current free tiers.
- I did not confirm whether Sentry offers a sponsored plan for open source (the pricing page does not mention one).

## 4. Testing without WebKit: Chromium emulation, cloud devices, manual smoke

### Takeaway
Chromium device emulation catches layout/viewport/touch/`isMobile` issues but never engine bugs: Safari JS API gaps, `Date` parsing, `100vh`, and WebKit CSS quirks. Since WebKit is off the table, use (a) a Playwright "mobile-chromium" project for responsive regressions, (b) a short manual smoke on a real iPhone before each `stage → main` release, and (c) optionally a cloud real-device service. BrowserStack is free for open-source projects; TestMu AI (formerly LambdaTest) starts at $39/month for live real devices.

### Cited Findings
- Playwright emulation covers userAgent, viewport, deviceScaleFactor, `isMobile` ("whether the meta viewport tag is taken into account and touch events are enabled"), hasTouch, locale, timezone, `colorScheme` (`light`/`dark`/`no-preference`) and `reducedMotion` (`reduce`/`no-preference`). Define `viewport`/`isMobile` after spreading `devices[...]`. Offline emulation does not reliably affect WebSockets/WebRTC. The docs describe emulating browser properties, not switching engines. — [Playwright emulation](https://playwright.dev/docs/emulation)
- BrowserStack open source plan: "unlimited testing" on Live, Automate and Percy, 3,500+ browsers/devices, 5 users, 5 parallels, for as long as the open source project lasts. The page does not state eligibility (public repo/license). — [BrowserStack open source](https://www.browserstack.com/open-source)
- LambdaTest now redirects to TestMu AI. Free plan: 5 live sessions/month of up to 2 minutes each, no real mobile devices, and a one-time 100 minutes of automation. Cheapest live real-device plan ("Real Device Plus Live"): $39/month billed annually. Real-device automation costs $199/month annually. — [TestMu AI pricing](https://www.testmuai.com/pricing/)

### Inferences
- Add a mobile Chromium project to `playwright.config.ts` without pulling WebKit. In Playwright, iPhone presets carry `defaultBrowserType: 'webkit'`, so override it explicitly; otherwise the run tries to launch WebKit. This comes from Playwright's device descriptors, as I recall them, not from the fetched page.
  ```ts
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'], browserName: 'chromium' } },
    { name: 'iphone-viewport-chromium',
      use: { ...devices['iPhone 13'], browserName: 'chromium', defaultBrowserType: 'chromium' } },
  ],
  ```
  Run the mobile projects only on smoke-tagged specs (`grep: /@mobile/`) to keep CI cheap. Also run one pass with `colorScheme: 'dark'` and `reducedMotion: 'reduce'`.
- Emulation does not catch: missing JS APIs in Safari, `Date` string parsing, `100vh` vs `dvh` with the iOS toolbar, `position: fixed` + virtual keyboard, `input type=date` native pickers, autofill styling, `-webkit-` prefix needs, Safari's 16px input auto-zoom, `backdrop-filter`, smooth scroll, IndexedDB/storage quirks in private mode, or WebView/in-app browser behavior.
- Low-cost real-Safari options without installing Playwright-WebKit:
  1. Safari on any team Mac (plus Safari Technology Preview for upcoming versions).
  2. Xcode's iOS Simulator running mobile Safari against the `stage` URL. It is free, but only covers the iOS versions installed in Xcode, with no old iOS 16 unless older runtimes are downloaded.
  3. One physical iPhone and one mid/low-end Android (e.g. an older Samsung A-series) kept as team test devices. This is the closest proxy to the Venezuelan audience.
  4. If the repo is not public/OSS, BrowserStack's paid Live plan or TestMu AI's $39/month plan for occasional checks of iOS 16.4/17.
  - Responsively App is only multi-viewport Chromium, so it does not add engine coverage beyond Playwright emulation (inference; not fetched).
- Manual release smoke checklist (about 10 minutes, on a real iPhone in Safari plus a real Android in Chrome, against `stage` before the `stage → main` PR):
  1. Cold load of `/login`: no blank screen. Check that Safari Web Inspector (via cable) shows no console errors.
  2. Log in with a fixed E2E account (by key, per `e2e/fixtures/users.json`), then the obras list renders.
  3. Open an obra. Tabs, Tablero and Cronograma render, and dates show correctly (no `Invalid Date`/`NaN`).
  4. Create or edit a form with date and number inputs. The keyboard does not cover the submit button, and the page does not zoom on focus.
  5. Open and close dialogs/sheets (`AlertDialog`). The bottom bar respects the safe area, and the page height is right (`dvh`).
  6. Upload a comprobante (camera/file picker).
  7. Scroll long lists. Sticky headers stay in place, and there is no horizontal overflow.
  8. Put the app in the background for 5+ min, then return. The token refresh works and the "new version" notice appears after a deploy.
  9. Switch the OS to dark mode and reduced motion. Nothing breaks.
  10. Open a shared link from WhatsApp (in-app browser).
  - Record the device, OS and browser versions in the PR, matching CLAUDE.md's evidence-in-PR rule.

### Gaps
- I did not verify BrowserStack's OSS eligibility criteria or Sauce Labs pricing/free tiers in this session.
- I did not confirm the exact Playwright 1.59 device descriptor fields from source.

## 5. Build: Vite `build.target`, `@vitejs/plugin-legacy`, polyfills, polyfill.io

### Takeaway
Don't add legacy bundles. The Tailwind v4 CSS floor (Safari 16.4) already excludes old browsers, so a legacy JS build would only produce a working script on top of broken styles. If one or two modern APIs are needed, import a specific `core-js` module or hand-write a fallback in the same commit. Never load polyfills from a third-party CDN: polyfill.io was turned into malware in 2024.

### Cited Findings
- `@vitejs/plugin-legacy`: with `renderLegacyChunks: false` plus `modernPolyfills: [...]`, it adds only a modern polyfill chunk. Using `modernPolyfills: true` (auto) is discouraged unless `modernTargets` is set, because `core-js@3` is aggressive and can add about 15 kB even when targeting native ESM. Default `modernTargets` is `'edge>=105, firefox>=106, chrome>=105, safari>=16.4, chromeAndroid>=105, iOS>=16.4'`. Usage detection (`@babel/preset-env` with `useBuiltIns: 'usage'`) covers ES features only; DOM API polyfills must be added via `additionalModernPolyfills`. Legacy chunks double the output and need inline scripts, which require CSP hashes (`cspHashes`). — [plugin-legacy README](https://github.com/vitejs/vite/tree/main/packages/plugin-legacy)
- The Vite build targets are covered in section 1 (current major: `baseline-widely-available` → safari/ios 16.4, chrome 111; Vite 6: `modules` → safari 14, chrome 87). — [Vite](https://vite.dev/config/build-options), [Vite 6](https://v6.vite.dev/config/build-options)
- polyfill.io incident: Funnull acquired the domain and GitHub account in Feb 2024. By June 2024 the script was serving malicious redirects (to betting/adult/scam sites) to 100k+ sites. Cloudflare and Fastly set up safe mirrors, and Namecheap suspended the domain. — [BleepingComputer](https://www.bleepingcomputer.com/news/security/polyfillio-javascript-supply-chain-attack-impacts-over-100K-sites/), [Sonatype](https://www.sonatype.com/blog/polyfill.io-supply-chain-attack-hits-100000-websites-all-you-need-to-know)
- Later estimates of affected sites are higher (Censys: 384,773 sites still linking; cside: 490k+, arguing "100k" was a PublicWWW cap). OFAC sanctioned Funnull in May 2025. The polyfill.io owners denied the allegations. — [TechRadar](https://www.techradar.com/pro/security/polyfill-code-breach-much-bigger-than-previously-thought-affects-hundreds-of-thousands-of-customers), [cside timeline](https://cside.com/blog/polyfill-io-supply-chain-attack-timeline) (OFAC detail via search summary; not fetched directly)

### Inferences
- Recommended `vite.config.ts` for Vite 6 (aligns JS output with the Tailwind CSS floor):
  ```ts
  build: {
    target: ['es2022', 'chrome111', 'edge111', 'firefox128', 'safari16.4', 'ios16.4'],
    cssTarget: ['chrome111', 'safari16.4', 'ios16.4', 'firefox128'],
  }
  ```
  If Vite is upgraded to the current major, the default `'baseline-widely-available'` already yields nearly the same list.
- Note that `build.target` only down-levels syntax (esbuild). It never polyfills APIs, which is exactly the class of bug CLAUDE.md warns about (`requestIdleCallback`). APIs need lint (section 2) plus feature-detect fallbacks.
- Self-host any polyfill (npm `core-js/actual/...` imports bundled by Vite). Never use `<script src="https://cdn...">` polyfills. Add a CSP `script-src 'self'` to stop that class of supply-chain injection.

### Gaps
- I did not measure the real bundle-size cost of specific `core-js` imports for this app.

## 6. Accessibility, reduced motion and color scheme across browsers (brief)

### Takeaway
Playwright can emulate `prefers-color-scheme` and `prefers-reduced-motion` in Chromium, so both can be covered in CI cheaply. Engine-specific differences (e.g. VoiceOver vs TalkBack behavior) still need the manual device pass.

### Cited Findings
- Playwright `colorScheme` accepts `light`/`dark`/`no-preference`, and `reducedMotion` accepts `reduce`/`no-preference`. — [Playwright emulation](https://playwright.dev/docs/emulation)

### Inferences
- Add one smoke spec with `test.use({ colorScheme: 'dark', reducedMotion: 'reduce' })`. Animations should respect `motion-safe:`/`motion-reduce:` Tailwind variants. Add a 30-second VoiceOver check (iPhone) to the manual checklist for the primary flow.

### Gaps
- I did not research axe-core/Playwright integration or browser-specific ARIA differences in this session.
