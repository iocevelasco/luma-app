# Mobile-web cross-browser pitfalls for a business SPA (iOS Safari, Chrome Android, Samsung Internet, in-app browsers) — as of Dec 2026

Scope note: 15 tool calls were used. Items under "Inferences" marked **[prior knowledge, not re-verified]** are well-established platform behaviour I did not re-fetch in this pass; the report writer should treat them as lower confidence or verify against MDN/WebKit before quoting.

## 1. iOS viewport, keyboard, safe areas, input zoom, fixed bars

### Takeaway
Since Chrome 108, Android Chrome matches iOS Safari: by default the on-screen keyboard resizes only the *visual* viewport, so `vh`/`dvh` and `position: fixed` do not move when it opens. Chrome lets you opt into the old behaviour with `interactive-widget`; Safari still does not support that key as of 26.x. iOS auto-zooms any input whose rendered font size is under 16px.

### Cited Findings
- `interactive-widget` values: `resizes-visual` (only the visual viewport shrinks), `resizes-content` (both viewports shrink, the pre-108 Android behaviour), `overlays-content` (neither shrinks; the keyboard covers content). — [Chrome for Developers: viewport resize behavior](https://developer.chrome.com/blog/viewport-resize-behavior)
- Chrome Android has defaulted to `resizes-visual` since Chrome 108. iOS Safari resizes only the visual viewport. Firefox Android resizes both. With `resizes-visual`, viewport units stay the same when the keyboard opens; with `resizes-content` they shrink. Chrome on iOS uses WebKit, so it ignores the key. — [Chrome for Developers](https://developer.chrome.com/blog/viewport-resize-behavior)
- caniuse lists `interactive-widget` as not supported in Safari iOS up to 26.5. A WebKit bug requesting it has been open since 2023. — [caniuse](https://caniuse.com/mdn-html_elements_meta_name_viewport_interactive-widget); [WebKit bug 259770](https://bugs.webkit.org/show_bug.cgi?id=259770). An Igalia BCD-watch report from January 2026 shows "support increases" for this key without naming the engine. This conflicts with caniuse and is unconfirmed. — [bcd-watch](https://bcd-watch.igalia.com/weekly/2026-01-12.html)
- Safari 27 release notes include these fixes: top and bottom fixed elements flickering during rubber-band scrolling; the page scrolling on its own while adjusting a selection inside a fixed-position element (for example a pinned search field); RTL fixed elements losing their content; and `scrollTo` during momentum scrolling interrupting the scroll. — [Safari 27 release notes](https://developer.apple.com/documentation/safari-release-notes/safari-27-release-notes.md)
- iOS auto-zooms an input when its rendered text is under 16px. Fixes: `font-size: max(16px, 1em)` on inputs; or `maximum-scale=1` in the viewport meta (iOS still allows pinch zoom, but other platforms lose zoom, which is an accessibility problem, so apply it to iOS only); or a scale-transform hack. — [Rick Strahl](https://weblog.west-wind.com/posts/2023/Apr/17/Preventing-iOS-Textbox-Auto-Zooming-and-ViewPort-Sizing); [CSS-Tricks (Josh Comeau TIL)](https://css-tricks.com/?p=339455)
- HeroUI and Nuxt UI both had to fix sub-16px inputs on mobile, Nuxt in February 2026. HeroUI is relevant because the SPA is migrating to HeroUI v3. — [HeroUI issue 5326](https://github.com/heroui-inc/heroui/issues/5326); [Nuxt UI issue 6040](https://github.com/nuxt/ui/issues/6040); [GitLab MR](https://gitlab.com/gitlab-org/gitlab/-/merge_requests/220666)

### Inferences
- With no `interactive-widget` in the meta tag, both major engines behave the same (visual viewport only). A bottom bar with `position: fixed; bottom: 0` therefore stays behind the keyboard instead of riding on top of it. To keep an input or action bar visible, listen to `window.visualViewport` `resize`/`scroll` and offset by `innerHeight - visualViewport.height - visualViewport.offsetTop`, guarded with `typeof window.visualViewport !== 'undefined'`. **[prior knowledge, not re-verified]**
- `100vh` on iOS equals the *large* viewport (toolbar collapsed), so full-height layouts overflow behind the browser UI. Use `100dvh`, which is already a project rule, or `svh` for things that must never be hidden. dvh, svh and lvh are supported since iOS 15.4 and Chrome 108. **[prior knowledge, not re-verified]**
- Safe areas: `env(safe-area-inset-*)` only returns non-zero values when the viewport meta has `viewport-fit=cover`. Bottom bars need `padding-bottom: env(safe-area-inset-bottom)`, or the home indicator overlaps them. **[prior knowledge, not re-verified]**
- Rubber-band and pull-to-refresh: use `overscroll-behavior: none|contain` on the scroll container (Safari 16+) for kanban and Gantt panes, so a horizontal drag does not trigger back-navigation or a page bounce. **[prior knowledge, not re-verified]**
- Users on iOS older than 27 still get the fixed-bar flicker during rubber-band scrolling that Safari 27 fixed. **[inference from release notes]**

### Gaps
- I could not confirm whether Safari 27.x shipped `interactive-widget` (caniuse vs. BCD-watch conflict). The Safari 27.3 notes (Dec 14, 2026) did not mention it in the parts I read.
- I did not fetch Apple's "Configuring the viewport" page or MDN `env()`, so safe-area details are unverified this pass.

## 2. Touch interactions: hover, tap delay, drag-and-drop, long-press

### Takeaway
HTML5 drag-and-drop events are not a reliable touch input. Build drag on the kanban and Gantt with Pointer Events plus `touch-action`. Safari 27 fixed `preventDefault()` on `pointerdown` not suppressing the synthetic mouse events on iOS, so older iOS still fires them.

### Cited Findings
- Safari 27: "Fixed calling `preventDefault()` during a `pointerdown` event to correctly suppress `mousedown` and `mouseup` events on iOS." Also fixed: text-selection handles blocked by a page's JS touch handlers, touch event property values being swapped with neighbouring values, and drag images of CSS-transformed elements not rendering. — [Safari 27 release notes](https://developer.apple.com/documentation/safari-release-notes/safari-27-release-notes.md)
- Safari 27 widened the touch hit area of small range-slider thumbs on iPadOS and visionOS. — [Safari 27 release notes](https://developer.apple.com/documentation/safari-release-notes/safari-27-release-notes.md)

### Inferences
- On iOS before 27, a drag library that calls `preventDefault` on `pointerdown` still receives a `mousedown`/`mouseup` pair. Libraries that listen to both can double-fire (click after drag), so a guard is needed. **[inference]**
- Drag-and-drop: use Pointer Events or a library with a touch sensor and an activation delay or distance. dnd-kit does this with `TouchSensor`/`PointerSensor` plus `delay`/`tolerance`, so vertical scrolling still works. Put `touch-action: none` only on the drag handle, not the whole card, or the list can't be scrolled. **[prior knowledge, not re-verified]**
- The 300ms tap delay is a legacy issue, avoided by `width=device-width` in the viewport meta on iOS and Chrome. `touch-action: manipulation` removes double-tap zoom on controls. **[prior knowledge, not re-verified; dated]**
- Hover-only UI, such as row actions that appear on hover or tooltips, is invisible on touch. Gate it with `@media (hover: hover) and (pointer: fine)` and give touch users always-visible controls, for example the "…" menu the project's IA rules already require. **[prior knowledge, not re-verified]**
- Long-press on iOS opens the link or image callout and text selection. Use `-webkit-touch-callout: none` and `user-select: none` on drag handles only. `-webkit-tap-highlight-color: transparent` removes the grey flash. **[prior knowledge, not re-verified]**

### Gaps
- I found no 2026 source on Samsung Internet-specific touch or DnD quirks.

## 3. Forms: date/number inputs, decimal comma, autofill, photo capture, HEIC

### Takeaway
For money, use `type="text" inputmode="decimal"` with your own parser that accepts both `,` and `.`. `type="number"` hides the raw value and the iOS decimal key follows the *device* locale, not the page. On iOS, photos from the picker are usually transcoded HEIC→JPEG, but the filename and the `accept` list are unreliable, so detect the format server-side from content.

### Cited Findings
- The decimal key on iOS follows the device region, not `<html lang>`. One WebKit report shows a comma in the field but "." on the keyboard. — [WebKit bug 247242](https://auto-bugs.webkit.org/show_bug.cgi?id=247242); [OSM thread 2024](https://lists.openstreetmap.org/pipermail/rails-dev/2024-April/030517.html)
- Regression reported on iOS 26.2–26.4 with German settings: deleting "," and typing "," again inserts "." in number inputs. — [Apple Developer Forums 818268](https://developer.apple.com/forums/thread/818268)
- iOS `inputmode="decimal"` is a tel-like pad with a decimal key and no "-" key, so negative values can't be typed. With `type="number"` the raw input can't be read. Workarounds are `type="text"`/`tel` plus regex. — [catskull iOS inputmode](https://catskull.net/ios-inputmode.html); [Ionic forum](https://forum.ionicframework.com/t/numeric-keyboard-decimal-separator/212705); [ctrl.blog](https://ctrl.blog/entry/html5-input-number-localization)
- Safari 27 fixed date and time inputs without min or max wrongly matching `:in-range`, `:in-range` on reversed time ranges, `field-sizing: content` clipping the placeholder on empty number inputs, and datalist type-to-select hijacking typing on iOS. — [Safari 27 release notes](https://developer.apple.com/documentation/safari-release-notes/safari-27-release-notes.md)
- HEIC handling on iOS:
  - When the `accept` list includes JPEG, Safari transcodes HEIC to the first listed type. On iOS, HEIC is converted to JPEG unconditionally, and there is a proposal to align with macOS, which converts only when HEIC isn't accepted. — [WebKit bug 239001](https://auto-bugs.webkit.org/show_bug.cgi?id=239001); [Apple forum 743037](https://developer.apple.com/forums/thread/743037)
  - Safari 17+ with `accept="image/*,image/heic"` can rename JPEGs to `.heic` or convert PNG/JPG to HEIC. Workaround: drop `image/heic` from `accept`. — [Apple forum 743049](https://developer.apple.com/forums/thread/743049); [WebKit bug 303803](https://bugs.webkit.org/show_bug.cgi?id=303803)
  - Files can arrive with a `.heic` name and JPEG content, so detect by content or MIME, not extension. — [plyr.fm commit](https://tangled.org/zzstoatzz.io/plyr.fm/commit/9eb4a0cd867bc2a1c5b71579a8d636994c9b46c6)
  - Transcoded JPEGs on iOS can lose EXIF (date and GPS), while macOS keeps it. — [WebKit bug 207088 list](https://lists.webkit.org/pipermail/webkit-unassigned/2022-December/1075175.html)
  - Safari 27: "Fixed an issue where HEIC images were incorrectly converted to JPEG when uploaded via drag-and-drop or file input." Behaviour therefore changed in 27, and HEIC may now arrive *unconverted*. — [Safari 27 release notes](https://developer.apple.com/documentation/safari-release-notes/safari-27-release-notes.md)

### Inferences
- After Safari 27, the server must accept real HEIC/HEIF, by converting with libheif/sharp or rejecting with a clear `code`, and a client preview using `<img src=blob:>` of HEIC works in Safari but **not** in Chrome Android. Use a size-checked client-side compression to JPEG/WebP via canvas where possible, or a server-generated thumbnail. **[inference]**
- Don't rely on EXIF from iOS uploads for receipt or site-photo dates. Ask for or record the date explicitly. **[inference]**
- `accept="image/*" capture="environment"` opens the camera directly on iOS and Android and *removes* the gallery option on Android, so offer two buttons or omit `capture`. **[prior knowledge, not re-verified]**
- Date inputs: native pickers differ. iOS shows a wheel or inline calendar, and `min`/`max` are not enforced in the UI on older iOS. The value is always `YYYY-MM-DD`, which fits the project's "day = string" rule. Validate server-side. **[prior knowledge, not re-verified]**
- Autofill: use `autocomplete="email"`, `current-password`, `new-password` and `one-time-code`. Chrome's yellow autofill background is styled via `:autofill`/`:-webkit-autofill` (box-shadow inset trick on the dark theme). **[prior knowledge, not re-verified]**

### Gaps
- I didn't verify current Samsung Internet number-input behaviour, or whether the iOS 26 comma regression is fixed in 27.x.
- Exactly what Safari 27 now sends for HEIC (original HEIC vs. JPEG, depending on `accept`) isn't spelled out in the notes. Needs a device test.

## 4. Downloads, PDFs, popups, ICS/webcal

### Takeaway
On iOS, calendar subscription works through `webcal://` natively. Android has no webcal handler, so offer a Google Calendar "add by URL" link and a copyable https URL. Downloads are the weakest feature in in-app browsers.

### Cited Findings
- Tapping `webcal://` on iPhone opens the native subscribe prompt. Android has no default `webcal://` handler, and the Google Calendar Android app can't subscribe to a URL; it must be done on Google Calendar web. — [addcal.co](https://addcal.co/blog/what-is-webcal-subscription-calendar-urls); [Apple: add calendar subscriptions](https://support.apple.com/102301); [OneCal](https://www.onecal.io/blog/how-to-subscribe-to-a-web-ics-calendar-in-google-calendar)
- Pattern for the Google Calendar subscribe link: `https://calendar.google.com/calendar/r?cid=<url-encoded webcal:// or https:// feed>`. It is **undocumented by Google**. If webcal is rejected, swap to https. Google's "From URL" accepts only http and https. — [OneCal](https://www.onecal.io/blog/how-to-subscribe-to-a-web-ics-calendar-in-google-calendar)
- In-app browsers often lack downloads. inappdebugger.com exists to test whether downloads work in a given host app. — [Paul Esch-Laurent, "The Pitfalls of In-App Browsers", Jul 2024](https://blog.master.dev/the-pitfalls-of-in-app-browsers/)

### Inferences
- Popup blocking: `window.open()` called after an `await` loses the user-activation window and is blocked, which is strict on iOS Safari. Pattern: open a blank window synchronously in the click handler and set its `location` after the fetch, or skip `window.open` and navigate to a server URL. **[prior knowledge, not re-verified]**
- Blob plus `a[download]`: supported in iOS Safari 13+, which shows a download prompt and saves to Files. In WKWebView-based in-app browsers (Instagram, Facebook, Gmail on iOS), blob downloads often do nothing. Safer: a server endpoint with `Content-Disposition: attachment`, authenticated through a short-lived signed URL (an `Authorization` header can't be attached to a plain navigation), and for PDFs an `inline` disposition so the native viewer opens. **[prior knowledge + inference]**
- The ICS feed URL is a bearer secret. Don't put it in a `cid=` link without telling the user it's being shared with Google. **[inference]**

### Gaps
- No primary Apple or WebKit source fetched on blob download behaviour in WKWebView in 2026.

## 5. Storage, cookies, ITP, bfcache, third-party dependencies

### Takeaway
A same-site, server-set, httpOnly `refresh_token` is not affected by ITP's 7-day cap. That cap applies to JS-set cookies and script-writable storage, plus server cookies only under third-party CNAME or IP cloaking. Anything kept in localStorage or IndexedDB on iOS can disappear after 7 days without a tap. Third-party cookies are fully blocked in Safari, so Google Sign-In relies on FedCM or redirect.

### Cited Findings
- ITP blocks all third-party cookies by default. Access is only possible through the Storage Access API or a temporary popup compatibility fix. — [WebKit Tracking Prevention](https://webkit.org/tracking-prevention/)
- "ITP deletes all cookies created in JavaScript and all other script-writeable storage after 7 days of no user interaction with the website." This covers IndexedDB, localStorage, sessionStorage, media keys, and service worker registrations and caches. Interaction means a click, tap or key press; scrolling doesn't count. Home-screen web apps are exempt. — [WebKit Tracking Prevention](https://webkit.org/tracking-prevention/)
- JS-set cookies on a landing page reached through a link decorated with click IDs are capped at 24h. — [WebKit Tracking Prevention](https://webkit.org/tracking-prevention/)
- HTTP-set cookies are capped at 7 days **only** when a first-party subresource resolves via a third-party CNAME or IP (cloaking). First-party infrastructure is not capped. — [WebKit Tracking Prevention](https://webkit.org/tracking-prevention/)
- Safari 27 adds `maxAge` in `cookieStore.set()`, secure cookies on loopback hosts, and fixes for IndexedDB blocking when another page's transaction is suspended in the background. — [Safari 27 release notes](https://developer.apple.com/documentation/safari-release-notes/safari-27-release-notes.md)
- bfcache:
  - Detect restores with `pageshow` and `event.persisted`. Never use `unload`: Safari often doesn't run it, and all iOS browsers are WebKit.
  - Add `beforeunload` only while there are unsaved changes.
  - Close IndexedDB, WebSockets and in-flight fetches on `pagehide` and reopen on `pageshow`.
  - On restore, refresh stale or sensitive data, or redirect if the login is no longer valid.

  — [web.dev bfcache](https://web.dev/articles/bfcache)
- Chrome now allows bfcache for `Cache-Control: no-store` pages, rolled out to 100% in March–April 2025. Pages are still evicted if cookies change or a no-store fetch response arrives, and the timeout is 3 minutes instead of 10. Other browsers may still exclude no-store pages. — [Chrome: bfcache for CCNS](https://developer.chrome.com/docs/web-platform/bfcache-ccns)

### Inferences
- The refresh cookie is server-set, httpOnly and same-site, so ITP's 7-day script-storage cap does **not** shorten it, unless the API host is fronted by a third-party CNAME such as some CDNs. Check DNS for the app host. Anything the SPA persists in localStorage (UI preferences, drafts, "last obra") should be treated as ephemeral on iOS. **[inference from cited ITP rules]**
- After a bfcache restore, the in-memory access token may be expired and the version-check and React Query data stale. On `pageshow` with `persisted`, trigger refetch and version check. React Query's `refetchOnWindowFocus` doesn't fire on bfcache restore by itself, so verify. **[inference]**
- Private mode: localStorage works in modern Safari private mode but is wiped at session end. The old Safari ≤10 `QuotaExceededError` on `setItem` is legacy. Still wrap storage access in try/catch. **[prior knowledge, not re-verified; dated]**
- SameSite: Chrome defaults cookies without the attribute to `Lax`. Set `SameSite=Lax` (or `Strict`) explicitly plus `Secure`. Because the landing is on another subdomain of the same registrable domain, it is same-site, so `Lax` still works for navigations from the landing. **[prior knowledge, not re-verified]**

### Gaps
- I didn't fetch Stripe or reCAPTCHA docs on third-party cookie or ITP effects.
- Stripe search results noted Embedded Checkout requires Safari/iOS 17+, and that Apple Pay in Embedded Checkout requires domain registration. — [Stripe Apple Pay docs](https://docs.stripe.com/apple-pay?platform=web). Not verified on the page itself.

## 6. In-app browsers (WhatsApp, Instagram, Facebook, Gmail) and Google Sign-In

### Takeaway
Google officially doesn't support GIS sign-in in Android or iOS WebViews, and Google OAuth has blocked embedded WebViews (`disallowed_useragent`) since September 30, 2021. Links opened inside Instagram, Facebook and similar WebViews will have Google sign-in fail, so detect them and offer email/password or an "open in browser" path. On iOS there is no reliable programmatic escape.

### Cited Findings
- GIS: "Android and iOS webviews are not supported for user sign-in." Google recommends Chrome Custom Tabs or SFSafariViewController instead. GIS supports only the latest two versions of each browser. Sign In With Google works on Chrome, Edge and Firefox (Android and iOS), and Safari on iOS and macOS. One Tap is not supported on Firefox iOS. "Because of ITP, iOS requires redirect mode" for the button. GIS fully supports FedCM since August 2023 and recommends it; FedCM may need CSP or COOP changes. — [Google Identity: supported browsers](https://developers.google.com/identity/gsi/web/guides/supported-browsers)
- Google OAuth blocks requests from embedded WebViews (Android WebView, WKWebView) with `disallowed_useragent`, enforced since Sep 30, 2021. A *site's* sign-in can break when another developer's app opens it in a WebView. Google tells those app makers to use default-browser handling, App/Universal Links, Custom Tabs or SFSafariViewController. Testing: add `disallow_webview=true` to the auth URL. — [Google Developers Blog, Jun 2021](https://developers.googleblog.com/en/upcoming-security-changes-to-googles-oauth-20-authorization-endpoint-in-embedded-webviews/)
- In-app browsers lack downloads and extensions. History and bookmarks are not shared with the device browser, so users must sign in again. The host app can inject JS: Instagram iOS monitors taps, and TikTok monitors keystrokes. They may run old engines on Android. — [Esch-Laurent, Jul 2024](https://blog.master.dev/the-pitfalls-of-in-app-browsers/)
- Escape routes:
  - Android: an `intent:` URL opens the default browser. Use auto-redirect with a fallback link.
  - iOS: no reliable escape. Hacks are `x-web-search://`, a Shortcuts x-callback, or `googlechromes://` from Instagram, which triggers a system prompt. Otherwise use manual "… → Open in browser" instructions.

  — [Esch-Laurent](https://blog.master.dev/the-pitfalls-of-in-app-browsers/); [dev.to: escaping Instagram's IAB on iOS](https://dev.to/jplogix/escaping-instagrams-in-app-browser-on-ios-and-why-its-so-hard-58om)
- Detection:
  - UA tokens: `Instagram`, `FBAN`/`FBAV`/`FB_IAB` (Facebook/Messenger), `musical_ly`/`trill_` (TikTok). UA sniffing is "fine as a fallback and dangerous as your only check".
  - The `inapp-spy` library covers WhatsApp among others.
  - In Felix Krause's testing, WhatsApp on iOS sent links to the system browser rather than an in-app WebView.

  — [HackerNoon](https://hackernoon.com/how-to-detect-instagram-facebook-and-tiktok-in-app-browsers); [inapp-spy](https://github.com/shalanah/inapp-spy); [Krause / inappbrowser.com](https://krausefx.com/blog/announcing-inappbrowsercom-see-what-javascript-commands-get-executed-in-an-in-app-browser)
- Stripe: for iOS apps, Stripe says a WebView checkout is unlikely to pass App Store review and to redirect to an external browser. Android can support WebView payment flows. — [Stripe digital goods guide](https://docs.stripe.com/mobile/digital-goods/checkout) (this guidance is for app developers, not for sites opened in third-party IABs)

### Inferences
- WhatsApp links likely open in the system browser on iOS per Krause, and on Android WhatsApp commonly uses Chrome Custom Tabs, which share Chrome's cookies and are a supported surface for GIS. So WhatsApp is the *least* risky channel; Instagram and Facebook are the riskiest. Gmail on iOS can open links in an in-app SFSafariViewController or in Safari or Chrome depending on user settings. SFSafariViewController is a supported surface, but its cookie jar is separate from Safari's on iOS 11+, so the `refresh_token` from Safari is not present. **[inference; WhatsApp Android and Gmail behaviour are prior knowledge, not re-verified]**
- Recommended UX: detect IABs with inapp-spy or UA. Then hide or disable the Google button, or show "Abre Luma en tu navegador para entrar con Google". On Android, offer an `intent://` link (`intent://host/path#Intent;scheme=https;package=com.android.chrome;end`). On iOS, show "… → Abrir en Safari" instructions and a copy-link button. Keep email/password and magic links working inside IABs. **[inference]**
- Stripe Embedded Checkout inside an IAB WebView: Apple Pay or Google Pay probably won't appear, and 3-D Secure redirects or popups may fail. Offer "open in browser" before checkout. **[inference; not verified]**

### Gaps
- I didn't find a primary Google statement on whether FedCM-based GIS works inside Android System WebView or WKWebView in 2026; the supported-browsers page just says WebViews are unsupported.
- I didn't verify Gmail app or WhatsApp Android link-handling behaviour as of 2026.
- The `x-safari-https://` scheme was not documented in any source found.

## 7. Background timers, visibility, polling version.json

### Takeaway
Don't rely on `setInterval` in hidden tabs. Chrome's intensive throttling batches chained timers to once per minute after 5 minutes hidden. Mobile browsers freeze background tabs entirely. Check version on `visibilitychange` to `visible`, on `pageshow` with `persisted`, and on focus, plus a slow interval while visible.

### Cited Findings
- Chrome 88 intensive throttling applies when the page has been hidden for more than 5 minutes, the timer chain count is at least 5, the page has been silent for at least 30 seconds, and there is no WebRTC. Timers are then checked once per minute. Chrome 87 already limited background timer wake-ups to once per minute in broader cases. — [Chrome: timer throttling in Chrome 88](https://developer.chrome.com/blog/timer-throttling-in-chrome-88)
- A 2022 intent proposed applying intensive throttling 10s after hiding for loaded pages; I couldn't confirm it shipped. — [blink-dev intent](https://groups.google.com/a/chromium.org/g/blink-dev/c/5SZB2CFFGqE)
- Use `pagehide`, not `unload`. `beforeunload` is unreliable. On iOS, every browser behaves like Safari. — [web.dev bfcache](https://web.dev/articles/bfcache)

### Inferences
- On iOS, `beforeunload` and `unload` don't fire reliably when the user switches apps or the tab is killed. Save drafts (Tiptap, forms) on `visibilitychange` to `hidden`, the last reliable event, and use `fetch(..., {keepalive:true})` or `sendBeacon` for fire-and-forget. **[prior knowledge, not re-verified]**
- Version-check toast: React Query `refetchOnWindowFocus` plus `refetchInterval` with `refetchIntervalInBackground: false` already follows this pattern. Add a `pageshow` handler for bfcache restores. **[inference]**

### Gaps
- No 2026 source fetched on iOS Safari background tab freezing timings or the Page Lifecycle `freeze` event in WebKit.

## 8. Low-end Android performance

### Takeaway
I found no fresh 2026 primary data in this pass. Treat this section as guidance to verify.

### Cited Findings
- Android in-app browsers use the System WebView, which updates via Play, but may run outdated internals on poorly-updated devices, which hurts performance and compatibility. — [Esch-Laurent](https://blog.master.dev/the-pitfalls-of-in-app-browsers/)
- GIS supports only the latest two versions of each browser, so old WebViews and Samsung Internet versions may break sign-in. — [Google Identity](https://developers.google.com/identity/gsi/web/guides/supported-browsers)

### Inferences
- Lazy-load heavy routes and libraries: Tiptap, the Gantt, Maps JS (already on demand per ADR-005), Stripe.js (already loaded manually) and reCAPTCHA. Load reCAPTCHA v3 only on the pages that need it, since its script runs continuously. Virtualize long kanban and Gantt lists. Measure INP and long tasks on a mid-range Android with CPU throttling ×4–6 in DevTools. **[prior knowledge / inference]**

### Gaps
- No current statistics on device mix, WebView version distribution or Samsung Internet share were gathered.
