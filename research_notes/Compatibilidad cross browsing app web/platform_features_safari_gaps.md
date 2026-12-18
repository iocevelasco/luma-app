# Platform features that break or differ in Safari/WebKit, Firefox and Samsung Internet (December 2026)

Context checked in the repo (2026-12-18): `packages/web/package.json` has `vite: ^6.0.0`, `tailwindcss: ^4.1.9`, `@heroui/react: ^3.2.7`, `react: 19.2.0`. `packages/web/vite.config.ts` sets **no `build.target`** and there is no `.browserslistrc`. That means the build uses the **Vite 6** default described below.

Legend for confidence:
- **[verified]**: checked this session against the cited primary source (MDN BCD JSON, WebKit blog, Tailwind/Vite docs).
- **[prior knowledge]**: from the researcher's training data, not re-fetched this session. The cited URL is where to verify it. Treat the version numbers as likely but unconfirmed.

Caveat on Samsung Internet: MDN BCD marks `samsunginternet_android` as a "mirror" of Chrome Android. Samsung Internet has its **own** version numbers (roughly Samsung 22 ≈ Chromium 111, Samsung 23 ≈ Chromium 115; [prior knowledge], https://en.wikipedia.org/wiki/Samsung_Internet). The fetch tool sometimes reported the Chrome number in the Samsung column. Read the Samsung figures below as "same Chromium version as Chrome", not as literal Samsung version numbers.

---

## 1. Tailwind CSS v4: minimum browsers, how it degrades, and fallbacks

### Takeaway
Tailwind v4 is designed for **Chrome 111 / Safari 16.4 / Firefox 128**. v4.1 added automatic fallbacks, so Safari 15.x renders and is usable, with some degraded details. There is no official "compat mode": the official legacy path is to stay on v3.4. The repo is on 4.1.9, so it already gets the 4.1 fallbacks.

### Cited Findings
- [verified] v4.0 "is designed for and tested on modern browsers" and core functionality depends on **Chrome 111 (Mar 2023), Safari 16.4 (Mar 2023), Firefox 128 (Jul 2024)**. — [Tailwind compatibility](https://tailwindcss.com/docs/compatibility)
- [verified] Tailwind relies heavily on native CSS variables. It uses native `color-mix()`, `min()`, `max()` and `round()`. Nesting is flattened at build time by Lightning CSS. — [Tailwind compatibility](https://tailwindcss.com/docs/compatibility)
- [verified] Bleeding-edge utilities (`field-sizing: content`, `@starting-style`, `text-wrap: balance`) get no fallback. The official advice: "if the browsers you're targeting don't support them, simply don't use those utilities and variants." — [Tailwind compatibility](https://tailwindcss.com/docs/compatibility)
- [verified] The compatibility page describes **no fallback or compat mode**. — [Tailwind compatibility](https://tailwindcss.com/docs/compatibility)
- [verified] The v4.1 motivation: on v4.0, "even basic things like colors and shadows might not render at all" on an old iPhone/iPad "stuck on Safari 15". — [Tailwind v4.1 blog](https://tailwindcss.com/blog/tailwindcss-v4-1)
- [verified] What v4.1 fixed for older browsers:
  - `oklab` colors now render in older Safari.
  - `@property`-dependent features ("shadows, transforms, gradients and more") now work in older Safari and Firefox.
  - Opacity-modifier colors (`bg-red-500/50`) get inlined fallbacks.
  - Gradients with explicit interpolation fall back to the browser default.

  — [Tailwind v4.1 blog](https://tailwindcss.com/blog/tailwindcss-v4-1)
- [verified] What remains: v4 "is still designed for modern browsers like Safari 16.4 and up". Older browsers are "usable" but "the odd shadow color [may] be different". — [Tailwind v4.1 blog](https://tailwindcss.com/blog/tailwindcss-v4-1)
- [verified, secondary] A Preflight crash in **Safari 16.4** with `color-mix()` on `currentColor` (placeholder color) was worked around and gated with `@supports`. The test matrix distinguishes 16.4 (crashed) from 16.6+. — [tailwindcss PR #17306 via search](https://redirect.github.com/tailwindlabs/tailwindcss/pull/17306)
- [prior knowledge] Raw feature support:

  | Feature | Safari | Chrome | Firefox |
  |---|---|---|---|
  | `oklch()`/`oklab()` | 15.4 | 111 | 113 |
  | `color-mix()` | 16.2 | 111 | 113 |
  | `@property` | 16.4 | 85 | 128 |
  | Cascade layers `@layer` | 15.4 | 99 | 97 |

  Where a browser lacks `@layer`, layered rules are dropped, which can leave the page practically unstyled. — https://caniuse.com/css-cascade-layers, https://caniuse.com/mdn-css_at-rules_property, https://caniuse.com/css-color-function

### Inferences
- On iOS ≤ 15.3 (no `@layer`), a Tailwind v4 stylesheet is likely to fail badly, not just degrade. On 15.4–16.3 it renders with 4.1 fallbacks.
- Using `color-mix()` in hand-written CSS, for example in `index.css` tokens, bypasses Tailwind's fallbacks. Supply a solid-color fallback declaration first, or wrap it in `@supports (color: color-mix(in srgb, red, blue))`.
- A practical floor for Luma is **iOS/Safari 16.4**. This aligns with Tailwind, Vite 8's Baseline target, and HeroUI v3, which is built on Tailwind v4.

### Gaps
- I did not find an official Tailwind statement on behavior with Samsung Internet versions older than Chromium 111.
- A rumoured "compatibility mode" config flag could not be confirmed in official sources. Treat it as nonexistent.
- I did not verify HeroUI v3's own published browser floor.

---

## 2. Vite build target, Baseline target and `@vitejs/plugin-legacy`

### Takeaway
The repo is on **Vite 6** with no `build.target`. Its default (`'modules'`) is **Chrome 87 / Edge 88 / Firefox 78 / Safari 14**. That is lower than Tailwind's floor, so JS syntax is transpiled further back than the CSS can support.

Neither Vite target polyfills APIs: esbuild/Rolldown only downlevels **syntax**. Calling `Object.groupBy` on iOS 16 still throws. `plugin-legacy` only matters for browsers without native ESM, which is a negligible audience in 2026, though it can also inject modern polyfills.

### Cited Findings
- [verified] **Vite 6** default browser range: Chrome ≥87, Firefox ≥78, Safari ≥14, Edge ≥88. — [Vite 6 build guide](https://v6.vite.dev/guide/build)
- [verified] **Vite 7** changed the default from `'modules'` to `'baseline-widely-available'`:
  - Chrome 87 → 107
  - Edge 88 → 107
  - Firefox 78 → 104
  - Safari 14 → 16.0

  — [Announcing Vite 7](https://vite.dev/blog/announcing-vite7); [v7 build guide](https://v7.vite.dev/guide/build)
- [verified] Even with a lower custom `build.target`, the output requires native dynamic import and `import.meta`. — [v7 build guide](https://v7.vite.dev/guide/build)
- [verified] The current major (**Vite 8**, docs v8.4.2) fixes the Baseline target per major. Its default is `['chrome111','edge111','firefox114','safari16.4','ios16.4']`, which is Baseline Widely Available as of 2026-01-01. — [Vite build guide (current)](https://vite.dev/guide/build); [Vite build options](https://vite.dev/config/build-options); [Migration from v7](https://vite.dev/guide/migration)
- [verified] On `@vitejs/plugin-legacy`: "Legacy browsers can be supported via @vitejs/plugin-legacy… The legacy chunks are conditionally loaded only in browsers that do not have native ESM support." — [Vite build guide](https://vite.dev/guide/build)
- [prior knowledge] `plugin-legacy` has a `modernPolyfills` option that injects core-js polyfills, detected by usage, into the **modern** chunk too. That is the only part useful in 2026: it covers things like `Object.groupBy` on Safari 16.4–17.3. The cost is bundle size, plus a Babel pass that slows the build. — https://github.com/vitejs/vite/tree/main/packages/plugin-legacy

### Inferences
- **Recommendation:** set `build.target: ['chrome111','edge111','firefox114','safari16.4','ios16.4']` explicitly. That is Vite 8's default and matches Tailwind's floor, so the JS and CSS floors agree. Then handle API gaps with targeted feature detection, or with `modernPolyfills: ['es.object.group-by', 'es.promise.with-resolvers', ...]`. Do not use full `plugin-legacy` with `renderLegacyChunks`: the no-ESM audience (Safari < 11, Chrome < 61) is effectively zero in 2026.
- Optionally add an ESLint rule (`eslint-plugin-compat` with a browserslist, or `eslint-plugin-baseline-js` / `@eslint/css` `use-baseline`) to flag APIs above the floor at write time. This matches the CLAUDE.md "rules enforced at write time" policy.

### Gaps
- I did not measure the bundle-size cost of `modernPolyfills` for this codebase.

---

## 3. JS APIs missing or throwing in Safari/iOS versions still in use

### Takeaway
On iOS 16.4–17.3, the common "modern JS" footguns are `Object.groupBy`/`Map.groupBy`, `Promise.withResolvers`, the Set methods (missing before 17.0) and `Promise.try` (18.2). **`requestIdleCallback` still does not ship in any stable Safari** (preview, behind a flag), so it is missing on every iPhone. The **Navigation API** only arrived in Safari 26.2 (Firefox 147). **File System Access pickers** never shipped in Safari or Firefox.

### Version share context
- [verified] Apple (Feb 2026, App Store data): 66% of all active iPhones were on iOS 26, 24% on iOS 18 and 10% on earlier versions. — [MacRumors](https://www.macrumors.com/2026/02/17/how-popular-is-ios-26/); [9to5Mac](https://9to5mac.com/2026/02/13/apple-announces-ios-26-usage-numbers-heres-how-they-compare/)
- [verified, secondary] TelemetryDeck, end of Oct 2026: iOS 26 55.0%, iOS 27 36.4%, iOS 18 6.6%. By end of Nov 2026, iOS 27.2 led with 53.8%. TelemetryDeck's page has internal inconsistencies, so weight these numbers lightly. — [TelemetryDeck](https://telemetrydeck.com/survey/apple/iOS/majorSystemVersions/)
- [verified] **Analytics trap:** Safari 26 on iOS freezes the OS in the UA string at **"iPhone OS 18_6"** and plans to "hold the OS release constant forever". User-agent-based analytics such as StatCounter undercount iOS 26+ and overcount iOS 18. Chrome on iOS reports the real version. — [WebKit bug 298260](https://bugs.webkit.org/show_bug.cgi?id=298260); [WebKit bug 298473](https://bugs.webkit.org/show_bug.cgi?id=298473); [51Degrees](https://51degrees.com/blog/apple-ios26-safari26-user-agent-string-device-detection); [MacRumors Jan 2026](https://www.macrumors.com/2026/01/08/ios-26-shows-unusually-slow-adoption/)
- Gap: no reliable 2026 figure for iOS ≤17 share in Venezuela or Spain specifically.

### Support table: MDN BCD, fetched this session [verified]
Safari iOS mirrors Safari. Sources: [BCD Array.json](https://raw.githubusercontent.com/mdn/browser-compat-data/main/javascript/builtins/Array.json), [Object.json](https://raw.githubusercontent.com/mdn/browser-compat-data/main/javascript/builtins/Object.json), [Promise.json](https://raw.githubusercontent.com/mdn/browser-compat-data/main/javascript/builtins/Promise.json), [Set.json](https://raw.githubusercontent.com/mdn/browser-compat-data/main/javascript/builtins/Set.json), [Window.json](https://raw.githubusercontent.com/mdn/browser-compat-data/main/api/Window.json), [WebKit Safari 26.2](https://webkit.org/blog/17640/webkit-features-for-safari-26-2/)

| API | Chrome | Firefox | Safari / iOS | Note |
|---|---|---|---|---|
| `Array.prototype.at` | 92 | 90 | 15.4 | fine at a 16.4 floor |
| `Array.prototype.findLast` | 97 | 104 | 15.4 | fine |
| `Array.prototype.toSorted` / `toReversed` / `with` | 110 | 115 | 16.0 | fine at a 16.4 floor; Firefox 114 (Vite 8 target) lacks it |
| `Array.fromAsync` | 121 | 115 | 16.4 | Chrome < 121 lacks it |
| `Object.groupBy` | 117 | 119 | **17.4** | Safari 16.4 had `Array.prototype.groupToMap` (removed in 17.4). **Throws on iOS 16.x and 17.0–17.3** |
| `Object.hasOwn` | 93 | 92 | 15.4 | fine |
| `Promise.withResolvers` | 119 | 121 | **17.4** | throws on iOS < 17.4 |
| `Promise.try` | 128 | 134 | **18.2** | throws on iOS < 18.2 |
| Set `union`/`intersection`/`difference`/`isSubsetOf` | 122 | 127 | **17.0** | throws on iOS 16 |
| `requestIdleCallback` | 47 | 55 | **not shipped** (preview, behind flag) | ReferenceError if called bare, on **every** iPhone |
| Navigation API (`window.navigation`) | 102 | **147** | **26.2** | missing on iOS ≤ 26.1 and older Firefox |
| `showOpenFilePicker` / `showSaveFilePicker` / `showDirectoryPicker` | 86 | no | **no** | Chromium desktop only; never on iOS |

Also verified as new in **Safari 26.2**: `scrollend` event, `Map/WeakMap.getOrInsert()`, `Math.sumPrecise()`, `command`/`commandfor` buttons, `hidden="until-found"`, `document.activeViewTransition`, and Intl.DateTimeFormat `timeZone` fixes. — [WebKit Safari 26.2](https://webkit.org/blog/17640/webkit-features-for-safari-26-2/)

### Not re-fetched this session [prior knowledge] (verify on caniuse/MDN)
- `structuredClone`: Safari 15.4, Chrome 98, Firefox 94. — https://caniuse.com/mdn-api_structuredclone
- `Intl.Segmenter`: Safari 14.1, Chrome 87, Firefox **125**. — https://caniuse.com/mdn-javascript_builtins_intl_segmenter
- View Transitions, same-document (`document.startViewTransition`): Safari 18.0, Chrome 111, Firefox 144. Cross-document `@view-transition`: Safari 18.2, Chrome 126. — https://caniuse.com/view-transitions
- `scheduler.yield()`: Chrome 129, Firefox 142. **Not in Safari.** `scheduler.postTask`: also not in Safari. — https://caniuse.com/mdn-api_scheduler_yield
- `CSS.supports()`: universally available, including Safari 9+. — https://caniuse.com/mdn-api_css_supports
- `<dialog>` + `showModal()`: Safari 15.4. `closedby` attribute: Chrome 134, not in Safari. — https://caniuse.com/dialog
- `popover` attribute: Safari 17.0, Chrome 114, Firefox 125. — https://caniuse.com/mdn-api_htmlelement_popover
- `inert`: Safari 15.5, Chrome 102, Firefox 112. — https://caniuse.com/mdn-html_global_attributes_inert
- `crypto.randomUUID()`: Safari 15.4, Chrome 92, Firefox 95. Only in **secure contexts**: it is `undefined` over plain-HTTP LAN IPs, e.g. testing on a phone at `http://192.168.x.x:5173`. — https://caniuse.com/mdn-api_crypto_randomuuid
- `BroadcastChannel`: Safari 15.4. — https://caniuse.com/broadcastchannel
- `ResizeObserver`: Safari 13.1. `IntersectionObserver`: Safari 12.1. — https://caniuse.com/resizeobserver
- `Notification` / Web Push on iOS: only from iOS **16.4**, and only for a web app **added to the Home Screen**. In a regular Safari tab, `window.Notification` is `undefined`. — https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
- Web Share (`navigator.share`): Safari 12.1 / iOS 12.2, Chrome Android 61. **Not on Firefox desktop**; partial on Chrome desktop. Requires a user gesture. — https://caniuse.com/web-share
- Async Clipboard API:
  - `writeText`: Safari 13.1.
  - `ClipboardItem`: Safari 13.1.
  - Safari requires the write to happen **synchronously within a user gesture**. An `await fetch()` before `writeText` loses the gesture and throws `NotAllowedError`. Workaround: pass a `Promise<Blob>` into `new ClipboardItem({...})` synchronously.
  - `readText` in Safari shows a native "Paste" callout.

  — https://webkit.org/blog/10855/async-clipboard-api/
- `HTMLInputElement.showPicker()`: Safari 16.0, Chrome 99, Firefox 101. Requires transient user activation. Throws `NotAllowedError` without a gesture, or a `SecurityError` in a cross-origin iframe. — https://caniuse.com/mdn-api_htmlinputelement_showpicker
- `Intl.DurationFormat`: Safari 16.4, Chrome 129, Firefox 136. — https://caniuse.com/mdn-javascript_builtins_intl_durationformat

### Detection / fallback patterns
- Always use property access on `window`: `typeof window.requestIdleCallback === 'function'`. A bare identifier, even with `?.`, throws ReferenceError. This is already a rule in CLAUDE.md, and `requestIdleCallback` is the canonical example because it is missing on 100% of iPhones.
- For ES built-ins (`Object.groupBy`, `Promise.withResolvers`, Set methods, `Promise.try`):
  - Either avoid them (use `reduce`, `new Promise` with captured resolvers, or Array-based set ops),
  - Or add targeted core-js imports or `plugin-legacy` `modernPolyfills`.
  - TypeScript's `lib: ["ES2024"]` will happily type-check them, so `tsc` is no safety net. Lint with `eslint-plugin-compat` or `es-x`.
- Navigation API / View Transitions: progressive enhancement only, with `if ('startViewTransition' in document)`. React Router does not need the Navigation API.
- File System Access: always fall back to `<input type="file">` and `<a download>`.

### Gaps
- `structuredClone`, `scheduler`, View Transitions, popover and the other [prior knowledge] rows were not re-fetched, because of the tool-call budget.
- Samsung Internet-specific version numbers were not verified.

---

## 4. Dates, Intl and timezones

### Takeaway
Use ISO 8601 with `T` everywhere. Date-only strings parse as **UTC**, while date-time strings without an offset parse as **local**. That mismatch causes off-by-one-day bugs in the Americas, which are UTC−4 (Venezuela) and UTC−3/−5 elsewhere. VES currency symbols depend on the engine's ICU/CLDR version.

### Cited Findings
- [verified] Safari 26.2 fixed bugs in `Intl.DateTimeFormat` with the `timeZone` option and added support for "non-continental" time zones. Older Safari has timezone-formatting bugs. — [WebKit Safari 26.2](https://webkit.org/blog/17640/webkit-features-for-safari-26-2/)
- [verified] In ICU/CLDR data for `es_VE`:
  - `VES` has symbol **"Bs.S"** ("bolívar soberano").
  - `VEF` has "Bs." ("bolívar venezolano (2008–2018)").
  - Older ICU (pre-2018) only knows `VEF`, sometimes as "Bs.F.".
  - `es_VE` inherits from `es_419`.

  — [Apple ICU es_VE (ICU-66109)](https://opensource.apple.com/source/ICU/ICU-66109/icuSources/data/curr/es_VE.txt.auto.html); [AOSP ICU es_VE](https://mirrors.sustech.edu.cn/AOSP/external/icu/icu4c/source/data/curr/es_VE.txt); [localeplanet es_VE](https://www.localeplanet.com/icu/es_VE/index.html)
- [prior knowledge] Date parsing:
  - `new Date('2026-08-13 10:00')` (space, no `T`) is implementation-defined. Safari returns `Invalid Date`; Chrome/Firefox parse it as local.
  - `new Date('2026-08-13')` is UTC midnight, so in Caracas it displays as Aug 12, 20:00.
  - `new Date('2026-08-13T10:00')` is local time.

  — https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Date/parse
- [prior knowledge] `Intl.NumberFormat('es-VE', {style:'currency', currency:'USD'})` renders "US$" in many CLDR versions, not "$". `es-ES` puts the symbol after the number ("1.234,56 €"). `es-ES` also does **not** group 4-digit numbers ("1234,56", CLDR `minimumGroupingDigits: 2`), which surprises people comparing it to `es-VE` or `es-AR`. — https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat

### Inferences
- Keep day-only values as `YYYY-MM-DD` strings (already a Luma rule). For display, format with `timeZone: 'UTC'`, or parse the parts manually.
- Don't rely on CLDR for the bolívar symbol. Pass `currencyDisplay: 'code'`, or format the number with `style: 'decimal'` and prepend the app's own "Bs." label, so it is consistent across iOS versions and Android ICU builds. Snapshot tests of formatted currency will differ between Node's ICU and browsers.

### Gaps
- No direct cross-browser comparison of `es-VE` + `VES` output was found.
- Whether any engine knows the `VED` code (digital bolívar, 2021) was not verified.

---

## 5. CSS gotchas (Safari / Firefox / Samsung)

### Takeaway
At a Safari 16.4 floor, the big remaining risks are:
- `backdrop-filter` needs `-webkit-` before Safari 18. Tailwind/Lightning CSS adds the prefix only if the target includes old Safari.
- `@starting-style` and `text-wrap: balance` need Safari 17.5.
- `field-sizing` and `scrollbar-color` need Safari 26.2.
- `100vh` versus the iOS toolbar.

### Cited Findings
- [verified] `field-sizing` and `scrollbar-color` shipped in **Safari 26.2**. — [WebKit Safari 26.2](https://webkit.org/blog/17640/webkit-features-for-safari-26-2/)
- [verified] Tailwind exposes `field-sizing`, `@starting-style` and `text-wrap: balance` with no fallback. — [Tailwind compatibility](https://tailwindcss.com/docs/compatibility)
- [prior knowledge] Per-property notes (each item's source follows it):
  - Viewport units: `dvh`/`svh`/`lvh` from Safari 15.4, Chrome 108, Firefox 101. On iOS, `100vh` equals the *large* viewport, so content sits under the toolbar. Use `100dvh` with `100vh` as the preceding fallback line. — https://caniuse.com/viewport-unit-variants
  - `backdrop-filter`: unprefixed only from Safari 18.0; Safari 9–17 need `-webkit-backdrop-filter`. Firefox 103+. — https://caniuse.com/css-backdrop-filter
  - Flexbox `gap`: Safari 14.1. Irrelevant at a 16.4 floor, but it breaks iOS ≤14.4. — https://caniuse.com/flexbox-gap
  - `:has()`: Safari 15.4, Chrome 105, Firefox **121**. — https://caniuse.com/css-has
  - Container queries (size): Safari 16.0, Chrome 105, Firefox 110. Style queries: Safari 18, Chrome 111; Firefox not yet. — https://caniuse.com/css-container-queries
  - Subgrid: Safari 16.0, Firefox 71, Chrome **117**. — https://caniuse.com/css-subgrid
  - `text-wrap: balance`: Safari 17.5, Chrome 114, Firefox 121. `text-wrap: pretty`: Safari 26, Chrome 117; Firefox not yet. — https://caniuse.com/css-text-wrap-balance
  - `@starting-style`: Safari 17.5, Chrome 117, Firefox 129. — https://caniuse.com/mdn-css_at-rules_starting-style
  - `overscroll-behavior`: Safari **16.0**. Before that it was ignored, so pull-to-refresh and scroll chaining leaked out of modals and the Gantt. — https://caniuse.com/css-overscroll-behavior
  - Scrollbar styling: `::-webkit-scrollbar` works in Safari/Chrome. `scrollbar-width`/`scrollbar-color` work in Firefox 64+ and Chrome 121+; `scrollbar-color` arrived in Safari only in 26.2. In Chrome 121+, setting the standard properties **disables** `::-webkit-scrollbar` rules. iOS overlay scrollbars ignore most styling. — https://developer.chrome.com/docs/css-ui/scrollbar-styling
  - `position: sticky`: it does not stick if any ancestor between the element and the scroll container has `overflow: hidden|auto|scroll`. The ancestor with `overflow` becomes the sticky scope. This is the same in all engines and is a common Gantt/table-header bug. Safari needed `-webkit-sticky` before 13. — https://caniuse.com/css-sticky
  - `color-mix()`: Safari 16.2; see section 1 for the 16.4 `currentColor` crash.

### Inferences
- With Vite 6's default target (`safari14`), Lightning CSS (used by `@tailwindcss/vite`) may still emit `-webkit-backdrop-filter`. But hand-written CSS in `index.css` should include the prefix explicitly or be checked.
- For the "chrome dark / content light" layout on iOS:
  - Full-height shells should use `min-h-dvh` / `h-dvh`.
  - Fixed bottom bars need `padding-bottom: env(safe-area-inset-bottom)`.
  - The page needs `viewport-fit=cover` in the meta viewport.

### Gaps
- None of the [prior knowledge] CSS rows were re-fetched this session.
- Firefox status for `text-wrap: pretty` and style queries as of Dec 2026 was not verified.

---

## 6. Baseline (web-features) as a compatibility policy

### Takeaway
Baseline classifies each web feature against the core browser set:
- **Newly available**: works in all core browsers.
- **Widely available**: 30 months after that point.

Vite 8's default target *is* "Baseline Widely Available as of 2026-01-01", that is Chrome/Edge 111, Firefox 114 and Safari/iOS 16.4. That makes a clean, defensible floor for Luma.

### Cited Findings
- [verified] Definitions:
  - **Newly available**: "supported by all of the core browsers, and is therefore interoperable".
  - **Widely available**: "30 months have passed since the newly interoperable date".
  - **Limited availability**: before that.
  - **Core browser set**: Chrome (desktop + Android), Edge, Firefox (desktop + Android) and Safari (macOS + iOS).
  - Features newly available in a year form a target such as "Baseline 2025".
  - Browserslist supports Baseline queries.

  — [web.dev/baseline](https://web.dev/baseline)
- [verified] The Baseline concept originated with the Chrome team and is now defined by the WebDX Community Group. — [web.dev/baseline](https://web.dev/baseline)
- [verified] Vite 8 targets Baseline Widely Available, with a date fixed per major (2026-01-01): `chrome111, edge111, firefox114, safari16.4, ios16.4`. — [Vite migration guide](https://vite.dev/guide/migration); [Vite build options](https://vite.dev/config/build-options)
- [prior knowledge] Tooling:
  - Browserslist queries `baseline widely available` and `baseline 2024`, backed by the `baseline-browser-mapping` package.
  - `@eslint/css` rule `use-baseline` for CSS.
  - MDN pages and caniuse show Baseline badges.
  - https://webstatus.dev shows per-feature status.

  — https://github.com/browserslist/browserslist#queries; https://github.com/web-platform-dx/baseline-browser-mapping

### Inferences
Proposed Luma policy:
1. **Floor**: Baseline Widely Available, pinned with `build.target: ['chrome111','edge111','firefox114','safari16.4','ios16.4']`. This equals the Tailwind v4 floor.
2. **Allowed with fallback**: Newly-available features (e.g. `Object.groupBy`, Set methods, `@starting-style`, `text-wrap: balance`, popover), only with feature detection or `@supports` in the same commit.
3. **Forbidden without an explicit fallback**: Limited-availability features: `requestIdleCallback`, `scheduler.yield`, File System Access, the Navigation API until it becomes Widely Available, `field-sizing`, and `dialog[closedby]`.

Note that Samsung Internet and older Android WebViews are **not** in Baseline's core set. Mid/low-end Android devices in Venezuela running an old Samsung Internet or stock browser may sit below Chromium 111 even though "Baseline" says a feature is safe. Check real-user analytics, with the iOS UA freeze in mind, before lowering or raising the floor.

### Gaps
- No real-user browser-version data for Luma's users (Venezuela/Spain) was available.
- Regional StatCounter data for Venezuela was not fetched.
