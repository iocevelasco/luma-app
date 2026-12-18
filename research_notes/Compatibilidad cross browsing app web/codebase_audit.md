# Auditoría de código: riesgos cross-browser en `packages/web` y `packages/landing`

Alcance: lectura estática del repo (rama `chore/borrar-cuentas-de-prueba`, 2026-12-18) + inspección del build existente `packages/web/dist` (generado 2026-11-10, puede estar algo desactualizado respecto del código). No se modificó ningún archivo del proyecto. Las "fuentes" son rutas `archivo:línea` del repo; las versiones mínimas de navegador son las de MDN / caniuse / la página de compatibilidad de Tailwind (de conocimiento previo, **no se volvieron a consultar en esta auditoría**: hay que verificarlas antes de citarlas como definitivas).

## 1. Piso real de navegadores y configuración del build

### Takeaway
No hay un piso de navegadores declarado en ningún lado (no hay `build.target`, browserslist, plugin-legacy ni eslint-plugin-compat). En la práctica el piso lo fija Tailwind v4 (~Safari 16.4 / Chrome 111 / Firefox 128 para CSS completo; 4.1 agrega fallbacks que degradan sin romper) y varias dependencias que usan APIs de 2022-2023 sin guardas. Vite 6 transpila *sintaxis* a `safari14`, pero no agrega polyfills de *APIs*.

### Cited Findings
- `packages/web/vite.config.ts` y `packages/landing/vite.config.ts`: el bloque `build` sólo tiene `outDir` y `sourcemap`; sin `target`, así que rige el default de Vite 6 (`'modules'` = es2020, edge88, firefox78, chrome87, safari14). Vite instalado: 6.0.0 (`packages/web/node_modules/vite/package.json`).
- Sin browserslist ni `.browserslistrc` en la raíz ni en los `package.json`; sin `@vitejs/plugin-legacy` en `packages/web/package.json` / `packages/landing/package.json`.
- `packages/web/tsconfig.json:3,5` y `packages/landing/tsconfig.json:3`: `target: ES2020`, `lib: ["ES2020","DOM","DOM.Iterable"]`. Consecuencia buena: TypeScript rechaza en el código propio `Object.groupBy`, `.toSorted()`, `.findLast()`, `Promise.withResolvers`, etc. (por eso el grep sobre `src` no encontró ninguno). No protege a las dependencias.
- `eslint.config.js` (42 líneas, único para el monorepo): sólo `@eslint/js` recommended + `typescript-eslint` recommended. **No hay `eslint-plugin-compat`** ni reglas `no-restricted-globals`/`no-restricted-properties` para las APIs del browser.
- `postcss.config.mjs` (web y landing): sólo `@tailwindcss/postcss`. Tailwind 4.1.9 (`packages/web/node_modules/tailwindcss/package.json`).
- CSS compilado `packages/web/dist/assets/index-reqX9ltt.css` (314 KB): 89 `@property`, 239 `color-mix(`, 151 `:has(`, 6 `@container`, 115 propiedades individuales `translate:`/`scale:`/`rotate:`, 117 bloques `@supports (color:color-mix(in lab,red,red))` (fallbacks de Tailwind 4.1), un bloque `@supports (((-webkit-hyphens:none)) and (not (margin-trim:inline))) or ((-moz-orient:inline) ...)` (el fallback de Tailwind para navegadores sin `@property`), 10 `-webkit-backdrop-filter` (Tailwind/Lightning CSS agrega el prefijo solo), `@supports (height:100dvh)` y `@supports not (scrollbar-color:auto)`.
- Tailwind documenta soporte para Safari 16.4+, Chrome 111+, Firefox 128+ — [Tailwind compatibility](https://tailwindcss.com/docs/compatibility) (no re-consultado).

### Inferences
- En Safari 15.x / iOS 15 el CSS degrada (colores sin `color-mix`, reglas `:has()` ignoradas antes de 15.4) y algunas dependencias tiran excepciones (ver §2). En Chrome < 104 (WebViews Android sin actualizar) las clases `translate-*`, `-translate-y-1/2`, `scale-*` no aplican porque Tailwind v4 usa las propiedades individuales `translate:` → íconos y popovers centrados con translate se ven corridos.
- Recomendación: declarar el piso explícitamente (p. ej. `build.target: ['safari16', 'chrome111', 'firefox115']` o el que el negocio decida) y documentarlo en CLAUDE.md; agregar `eslint-plugin-compat` con un browserslist equivalente (sólo detecta código propio, pero es la red que hoy falta).

### Gaps
- No hay datos de analytics en el repo sobre qué navegadores/versiones usan los clientes; sin eso no se puede decidir si iOS 15 importa.

## 2. APIs del navegador y de JS (código propio y dependencias)

### Takeaway
El código propio está muy bien guardado (`typeof window.X === 'function'` en clipboard, share, matchMedia, ResizeObserver, randomUUID, scrollIntoView). Los dos únicos huecos propios son `useIsMobile` (MediaQueryList.addEventListener sin fallback, duplicado en dos archivos). Los riesgos reales vienen de dependencias que usan APIs nuevas sin guarda.

### Cited Findings — código propio
- **[Medio-bajo] `packages/web/src/hooks/use-mobile.ts:9-15` y `packages/web/src/components/ui/use-mobile.tsx:9-15`**: `window.matchMedia(...)` y `mql.addEventListener('change', …)` sin detección. `MediaQueryList.addEventListener` llegó en Safari 14; en iOS ≤ 13 tira `TypeError` dentro de un `useEffect` → el `ErrorBoundary` reemplaza la pantalla. Se usa en `components/ui/sidebar.tsx`, `components/ui/responsive-dialog.tsx`, `components/activities/activity-gantt.tsx`, `components/activities/task-board.tsx`, `components/materials/material-import.tsx`, `pages/projects/project-activities.tsx`, `pages/projects/project-materials.tsx` (todo el layout del panel vía sidebar). Fix: copiar el patrón ya correcto de `packages/web/src/hooks/use-compact-toolbar.ts:16-31` (guarda `typeof window.matchMedia` + fallback `addListener`) y dejar un solo `useIsMobile` (hay dos copias idénticas; `task-board.tsx:54` importa la de `ui/`, `activity-gantt.tsx:12` la de `hooks/`).
- Bien resuelto (no requiere cambios):
  - Clipboard: `components/organization/activation-link-dialog.tsx:71`, `components/chat/chat-conversation.tsx:63`, `components/projects/delete-project-dialog.tsx:148`, `components/subscription/copy-row.tsx:10`, `components/account/calendar-feed-card.tsx:77`, `pages/projects/project-materials.tsx:140`, `packages/landing/src/sections/Contact.tsx:23` — todos con `typeof …writeText === 'function'` y try/catch o fallback de texto seleccionable.
  - Web Share: `pages/projects/project-materials.tsx:1362-1378` (detecta `pointer: coarse`, `canShare`, `share`, ignora `AbortError` y cae a descarga directa), `:1456`, `:1492`.
  - `ResizeObserver`: `components/auth/google-sign-in-button.tsx:64`. `crypto.randomUUID`: `lib/chat/nexus-transport.ts:25`. `scrollIntoView`: `components/chat/chat-conversation.tsx:178`. `matchMedia` reduced-motion: `lib/chat/use-typewriter.ts:10`, landing `sections/Hero.tsx:33`, `sections/Roles.tsx:41`.
  - `hooks/use-version-check.ts:68-69`: usa `AbortController` + `setTimeout` en vez de `AbortSignal.timeout()` a propósito; escucha `vite:preloadError` (`:134`) para recargar cuando falla un chunk tras un deploy.
- No hay en `src` ningún uso de `requestIdleCallback`, `structuredClone`, `BroadcastChannel`, `Notification` (API), `showPicker`, `scheduler`, `startViewTransition`, `Intl.Segmenter`, `Object.groupBy`, `Promise.withResolvers`, `toSorted/toReversed/toSpliced/with`, `findLast`, `.at()`, `Set.union`, `Array.fromAsync`, `isWellFormed`, `navigator.vibrate`. Los `??=` (`lib/google-places.ts:104,159`, `lib/google-drive.ts:163`, `components/projects/location-field.tsx:74`, `lib/live/invalidation-batcher.ts:65`) los transpila esbuild: 0 apariciones en `dist`.

### Cited Findings — dependencias (bundle `packages/web/dist/assets`)
- **[Medio] `remark-gfm` 4.0.1 (vía `mdast-util-gfm-autolink-literal`) en el chunk principal `index-Dm1r2uc_.js`**: `new RegExp("(?<=^|\\s|\\p{P}|\\p{S})([-.\\w+]+)@…")`. Lookbehind llegó en Safari 16.4: en Safari < 16.4 tira `SyntaxError` al renderizar markdown con GFM → se cae `components/chat/chat-markdown.tsx:3-4` (chat/consultor) y lo atrapa el ErrorBoundary. Fix: subir el piso a 16.4 o, si importa iOS 15/16.0-16.3, envolver `ChatMarkdown` en un `ErrorBoundary` con fallback a texto plano y pasar `remarkPlugins` sin `remark-gfm` cuando `(() => { try { new RegExp('(?<=a)b'); return true } catch { return false } })()` sea falso. `markdown-view.tsx` no usa remark-gfm. El editor (`markdown-editor-*.js`, `marked` de tiptap) ya detecta lookbehind con try/catch.
- **[Bajo-medio] `react-aria` 3.53.1 (por HeroUI v3.2.7)**: `node_modules/.pnpm/@adobe+react-spectrum@3.47.7…/react-aria/dist/private/utils/runAfterKeyboard.mjs` llama `AbortSignal.timeout(timeout)` sin guarda (Safari 16+). Sólo corre en dispositivos táctiles cuando abre/cierra el teclado virtual, dentro de un `requestAnimationFrame`: en iOS 15 deja un error en consola y los callbacks de reposicionamiento de overlays no se disparan (popovers/menús mal ubicados con teclado abierto). No voltea la pantalla.
- **[Medio] `@svar-ui/react-gantt` 2.8.1** (`activity-gantt-DOmxfElT.js`): `.toSorted(` (Safari 16, Chrome 110, Firefox 115) y `.findLast(`/`.findLastIndex(` (Safari 15.4, Chrome 97, Firefox 104) sin guardas; `@svar-ui/react-filemanager` (`project-documents-AIl5Oumm.js`) usa `findLast` y `.at(-1)` (Safari 15.4). En navegadores más viejos el Cronograma/Documentos tira `TypeError` en interacción o render. Fix: piso declarado o polyfill puntual (core-js `es.array.to-sorted`, `es.array.find-last`, `es.array.at`) importado en `main.tsx`.
- `Object.hasOwn` (Safari 15.4) en el chunk principal (`K7=(e,t)=>{…Object.hasOwn(t,n)…}`, una utilidad de merge de una dependencia) — mismo tratamiento.
- Guardadas en dependencias: `structuredClone` (`typeof structuredClone=="function"`), `crypto.randomUUID` en zod, `Intl.Segmenter` en html2canvas, `ResizeObserver` en task-board (`typeof ResizeObserver>"u"`).

### Inferences
- Si el piso decidido es Safari 16.4+, los hallazgos de dependencias dejan de ser bugs y sólo queda `useIsMobile` (que igual conviene arreglar por la regla del repo).

### Gaps
- No se auditó el chunk de Stripe.js ni Google Identity/Maps (se cargan de CDN en runtime, fuera del bundle).
- El build en `dist` es del 2026-11-10; dependencias actualizadas después podrían cambiar el resultado. Re-correr el grep sobre un build nuevo.

## 3. Fechas y zonas horarias

### Takeaway
Bien resuelto. Los días sueltos (`YYYY-MM-DD`) se parsean a mano a medianoche local con `fromDayKey` y se serializan con `toDayKey`; los instantes vienen como ISO completo del servidor. No hay `new Date('…')` con strings no-ISO.

### Cited Findings
- `packages/web/src/lib/day-key.ts:1-23` (`toDayKey` sin `toISOString`, `fromDayKey` con `new Date(y, m-1, d)`), `lib/week.ts:8-18`, `lib/release-notes.ts:48`. 73 usos de `fromDayKey`/`parseISO` en `src`.
- Días de obra siempre con `fromDayKey`: `pages/projects/project-payments.tsx:720,737,740,830,881,909,954`, `project-expenses.tsx:807,883`, `components/activities/activity-gantt.tsx:269-271`, `activity-list.tsx:101`.
- Los 83 `new Date(x)` restantes reciben instantes ISO del servidor (`createdAt`, `occurredAt`, `periodStart` que es `Date` en `packages/api/src/models/SubscriptionPayment.ts:34-35`) o números. `Date.parse` sólo en `lib/chat/nexus-transport.ts:64` sobre `expiresAt` ISO con `|| 0`.
- Menores (no rompen): `components/ui/chart.tsx:244` `item.value.toLocaleString()` y `components/ui/calendar.tsx:193` `toLocaleDateString()` sin locale → usan el locale del dispositivo, no el de la app (el de calendar es sólo un `data-day`). `components/chat/chat-conversation.tsx:85` `toLocaleTimeString(undefined, …)` idem.

### Gaps
- No se verificó la API (fuera de alcance) en cuanto a que todos los campos de día viajen como `YYYY-MM-DD` y no como ISO con `T00:00:00Z`.

## 4. CSS y layout móvil

### Takeaway
Las pantallas de alto completo ya usan `h-screen supports-[height:100dvh]:h-dvh` y los fijos inferiores suman `env(safe-area-inset-bottom)`. Pero el viewport no tiene `viewport-fit=cover`, así que esos `env()` valen 0 en iOS; y quedan algunos `vh` en drawers/diálogos, un buscador a 14px que provoca zoom en iOS y `field-sizing` sin soporte en Safari/Firefox.

### Cited Findings
- **Viewport**: `packages/web/index.html:7` y `packages/landing/index.html:5` = `width=device-width, initial-scale=1.0`, sin `viewport-fit=cover` ni `interactive-widget`. Web no tiene `theme-color` (landing sí, `index.html:7`), ni manifest, ni `apple-mobile-web-app-*` (sólo `apple-touch-icon`, `:6`).
- **Safe area** (inefectiva sin `viewport-fit=cover`, `env()` resuelve a 0): `components/dashboard/navigation/dashboard-bottom-nav.tsx:18`, `components/ui/floating-action-button.tsx:71,73`, `components/layout/page-layout.tsx:159-160,213`, `components/chat/live-chat.tsx:70-71`, `components/support-whatsapp-button.tsx:34-35`, `components/common/form-panel.tsx:122`, `components/activities/activity-filter-bar.tsx:482`, `pages/projects/project-materials.tsx:1016`. Fix: agregar `viewport-fit=cover` al meta de web **y** revisar los fijos superiores (no hay ningún `safe-area-inset-top`/left/right: con cover, en landscape con notch el contenido lateral quedaría bajo la isla). Alternativa: dejarlo como está (Safari hace letterbox y no se tapa nada) y documentar que los `env()` son a futuro.
- **100vh**: buenos ejemplos `components/dashboard-layout.tsx:97`, `components/platform/platform-layout.tsx:67`, `components/auth/auth-split-layout.tsx:40` (`h-screen` + `supports-[height:100dvh]:h-dvh`). Restos:
  - `components/ui/responsive-dialog.tsx:67` `max-h-[85vh]` en el Drawer móvil y `components/subscription/card-checkout-dialog.tsx:86` `max-h-[92vh]`: en iOS `vh` = viewport grande, el drawer puede quedar con el pie bajo la barra de Safari y no se achica con el teclado. Fix: `max-h-[85dvh]` / `max-h-[92dvh]` (con `vh` de fallback si se quiere iOS < 15.4).
  - `pages/projects/project-advisor.tsx:84` `h-[50vh]` (menor). `components/routes/route-error.tsx:40` y `common/loading-indicator.tsx:30` `min-h-screen` y `ui/toast.tsx:19` `max-h-screen`: inocuos (sólo agregan scroll).
- **Zoom de iOS al enfocar inputs < 16px**: `ui/input.tsx:17` y `ui/textarea.tsx:15` correctos (`text-base md:text-sm`). Pero `components/ui/command.tsx:76` (`CommandInput`, `text-sm` sin variante base) se usa en `components/materials/provider-combobox.tsx:108` y `components/common/option-picker.tsx:169` → iOS hace zoom al tocar el buscador del combobox y no lo deshace. Fix (sin editar `components/ui/`, regla del repo): pasar `className="text-base md:text-sm"` en esos dos usos. También `components/organization/activation-link-dialog.tsx:95` (`Input readOnly … text-sm`) que se selecciona al foco: mismo fix. `ui/input-otp.tsx:54` `text-sm` en los slots (el input real es oculto de `input-otp`; verificar en dispositivo).
- **`field-sizing: content`**: `components/ui/textarea.tsx:15` y `components/chat/chat-conversation.tsx:368` (composer). Sin soporte en Safari/Firefox (Chrome 123+; caniuse no re-consultado) → el textarea no crece; queda en `rows={1|2}` (`chat-conversation.tsx:364`) con scroll interno. No rompe; si importa, autosize por JS con `scrollHeight` como fallback.
- **`:has()`**: `packages/web/src/index.css:442,452,456` (estilo de label/campo con error) y `components/ui/table.tsx:74,87`, 24 variantes `has-[…]`. Firefox < 121 y Safari < 15.4 ignoran la regla entera (degradación visual, no funcional).
- **Container queries**: `components/ui/card.tsx:78`, `components/ui/field.tsx:49` (Safari 16+).
- Scrollbars: `index.css:471-497` ya usa estándar + fallback `::-webkit-scrollbar` dentro de `@supports not (scrollbar-color:auto)`. Bien.
- Sticky: `components/common/form-shell.tsx:113-129` documenta y evita `sticky` en diálogos; landing `components/Nav.tsx:19` sticky + `backdrop-blur` (Tailwind agrega `-webkit-backdrop-filter`).
- `<input type="date">` en ~20 lugares (p. ej. `pages/projects/project-expenses.tsx:291`, `project-payments.tsx:333`, `project-new.tsx:327,339`, `components/activities/task-board.tsx:160`). `index.css:165-173` arregla `color-scheme` para que el ícono se vea en superficie clara. No hay reglas para `::-webkit-date-and-time-value` (en iOS el valor sale centrado y el input vacío no muestra placeholder). Menor.

### Gaps
- iOS 26 con barra de pestañas flotante cambió cómo se dibujan los fijos inferiores; no se pudo verificar sin dispositivo.
- No se verificó cómo se comportan los fijos inferiores (`live-chat`, FAB, barra de filtros) con el teclado abierto en iOS (no hay `visualViewport` en el código).

## 5. Interacción táctil, drag & drop, hover

### Takeaway
Pocas affordances sólo-hover, pero una es una acción destructiva invisible-pero-tocable. El drag & drop es de SVAR (Kanban/Gantt/FileManager); el Tablero cambia a otra vista en móvil, el gestor de documentos no.

### Cited Findings
- **[Medio] `pages/projects/project-activities.tsx:726`**: botón "Quitar evidencia" (destructivo) con `opacity-0 group-hover:opacity-100 focus-visible:opacity-100`. En Tailwind v4 `hover:` sólo aplica bajo `@media (hover: hover)`, así que en táctil nunca se ve; pero un elemento con `opacity: 0` **sigue recibiendo toques**: tocar la esquina de la foto abre el diálogo de borrar (hay `AlertDialog`, así que no borra solo). Además, por la guía de arquitectura de información lo destructivo va en el menú "…". Fix: `opacity-100 md:opacity-0 md:group-hover:opacity-100` o mejor moverlo a un menú.
- `components/ui/toast.tsx:80` (cerrar toast, `opacity-0 … group-hover:opacity-100`): invisible en táctil; los toasts se cierran solos, bajo impacto. `components/ui/sidebar.tsx:572` ya usa `md:opacity-0` (visible en móvil).
- Landing `packages/landing/src/sections/Team.tsx:49,51`: la bio de cada miembro sólo aparece con hover o `group-focus-within`; la tarjeta no tiene elemento enfocable → en táctil la bio nunca se ve. Fix: mostrarla siempre bajo `md`, o hacer la tarjeta enfocable/tap-toggle.
- DnD: no hay HTML5 DnD propio salvo soltar archivos en el chat (`components/chat/chat-conversation.tsx:221-250`, además hay botón de adjuntar). Kanban/Gantt/FileManager de `@svar-ui/*` 2.6-2.8. `components/activities/task-board.tsx:380,495` usa otra vista en móvil; `activity-gantt.tsx:407-408` usa `displayMode='chart'` en móvil. `components/documents/document-file-manager.tsx:405-421` depende de doble clic / Enter / menú contextual / Ctrl+D para abrir y descargar, sin rama móvil en `pages/projects/project-documents.tsx`.
- `touch-none` sólo en `ui/scroll-area.tsx:41` y `ui/slider.tsx:34` (correcto).

### Gaps
- No se pudo confirmar sin dispositivo si SVAR FileManager/Gantt soportan bien doble toque, long-press y arrastre táctil en iOS Safari.

## 6. Archivos: subir, descargar, compartir, calendario

### Takeaway
Subida con `accept` por MIME explícito y validación por `file.type`; descargas con `<a download>` + blob URL revocada a los 10 s, y en móvil Web Share con fallback. Riesgos: HEIC (Android/Samsung), descargas blob en WebViews in-app, y el botón `webcal://` mostrado en Android.

### Cited Findings
- 11 `<input type="file">`: `components/materials/material-photo.tsx:113`, `components/chat/chat-conversation.tsx:377`, `components/materials/material-invoice-dialog.tsx:152`, `components/platform/campaign-form.tsx:97`, `components/subscription/receipt-field.tsx:63`, `components/milestones/milestone-attachments-field.tsx:203`, `pages/projects/project-activities.tsx:692`, `project-expenses.tsx:367`, `project-materials.tsx:752`, `budget-import-form.tsx:202`. Ninguno usa `capture`.
- Tipos de imagen: `['image/jpeg','image/png','image/webp']` (`packages/shared/src/types/material.ts:10`, `packages/web/src/lib/chat/limits.ts:27`, `project-activities.tsx:693`); validación estricta por `file.type` (`lib/material-photo.ts:18`). **No hay mención de HEIC/HEIF en web ni api.** iOS convierte HEIC a JPEG cuando el `accept` no incluye HEIC; en Android (Samsung con "HEIF" activado) el selector filtra o entrega `image/heic` y se rechaza como "tipo inválido". Fix: aceptar `image/heic,image/heif` y convertir en el cliente/servidor, o al menos un mensaje que explique.
- `budget-import-form.tsx:203` `accept=".xlsx,.csv"` y `lib/parse-budget-spreadsheet.ts:89` ya contempla `file.type` vacío (archivos de iCloud). Bien.
- Descargas: `lib/download-blob.ts:1-12` (anchor temporal, `revokeObjectURL` diferido 10 s — correcto para Safari). Usado en `project-activities.tsx:1140`, `project-expenses.tsx:567,609`, `project-payments.tsx:504,546`, `project-materials.tsx`. En WebViews in-app (Instagram/Facebook/WhatsApp en Android) `blob:` + `download` suele no hacer nada: no hay detección.
- Popups: `hooks/subscription/use-subscription-queries.ts:164-175` abre la ventana **antes** del `await` y luego la redirige (patrón correcto para Safari). `components/documents/document-file-manager.tsx:420`, `hooks/google-drive/use-save-as-sheet.ts:50`, `hooks/documents/use-google-drive.ts:151`: `window.open` sincrónicos dentro de un gesto. Bien.
- Calendario: `components/account/calendar-feed-card.tsx:33-40,116-125` muestra siempre "Agregar a Google" (`calendar.google.com/calendar/r?cid=webcal://…`) y "Abrir en app de calendario" (`webcal://`). En Android Chrome `webcal://` no tiene handler (error o nada), y Google Calendar no permite suscribirse por URL desde la app móvil. Fix: detectar plataforma por capacidad no es posible para esquemas; mostrar `webcal://` con texto "iPhone/Mac/Outlook" y en el resto priorizar copiar la URL (ya existe, `:109`).

## 7. Almacenamiento, sesión, Google Sign-In y WebViews

### Takeaway
Las lecturas/escrituras "opcionales" (tour, feedback, versión) están en try/catch, pero las de sesión (`auth-provider`, `api-client`, `version-manager`) no. No hay detección de navegadores in-app, y Google Identity se usa en modo popup, que Google bloquea en WebViews embebidas.

### Cited Findings
- Con try/catch: `lib/onboarding-seen.ts:16-27`, `lib/first-project-redirect.ts:13-23`, `components/feedback/feedback-gate.tsx:17-30`, `components/update-notification.tsx:69-80`, `hooks/use-local-storage.ts`.
- **Sin try/catch** (~25 accesos): `providers/auth-provider.tsx:53,90,101-103,128,160-161,194-195,246-269` (sólo hay un try en `:168-200`), `lib/api-client.ts:244,260,264-265`, `lib/version-manager.ts:64,71,81,88`. Safari ≥ 11 ya no tira en navegación privada, pero `localStorage` puede ser `null` o tirar `SecurityError` cuando el usuario bloquea datos de sitios (Chrome "bloquear cookies", Firefox estricto) o en WebViews Android con `domStorageEnabled=false` → la app no arranca (pantalla en blanco antes del boundary si ocurre en el provider). Fix: un único `safeStorage` (get/set/remove con try/catch y fallback en memoria) usado por esos tres archivos.
- Cookie de refresh: `packages/api/src/services/session-issue.service.ts:35-50` `sameSite: 'lax'`, mismo origen que la SPA → no la afecta la ITP de Safari como cookie de terceros. El access token en `localStorage` sí está sujeto al tope de 7 días sin interacción de ITP para storage escrito por script (comportamiento de WebKit, no re-verificado); el refresh lo recupera.
- Google: `lib/google-identity.ts:78-85` `initialize({ ux_mode: 'popup', … })`; `lib/google-drive.ts:205-227` `initTokenClient` + `requestAccessToken` (mapea `popup_failed_to_open` a "popupBlocked"). `components/auth/google-sign-in-button.tsx:56-66` oculta el botón si el script no carga. **No hay detección de navegadores in-app** (`grep` de `FBAN|FBAV|Instagram|WebView|userAgent` en `src` = 0): abrir un link de invitación/activación desde WhatsApp/Instagram deja el botón de Google visible y Google responde `disallowed_useragent` o el popup no abre. La contraseña sigue disponible. Fix: detectar in-app (excepción razonable a "nunca user-agent", ya que no hay API de capacidad) y mostrar "Abrí en Safari/Chrome" o esconder Google ahí; o documentar la excepción en CLAUDE.md.

## 8. Monitoreo de errores y pruebas

### Takeaway
Hay ErrorBoundary por ruta, pero los errores sólo van a `console.error`: un crash que sólo pasa en Safari/iOS no llega a nadie. Los E2E corren sólo en Chromium Desktop (decisión explícita del equipo), y la única regla cross-browsing que vive en un hook es ninguna.

### Cited Findings
- `packages/web/src/components/error-boundary.tsx:37-72` (`componentDidCatch` → `console.error`), montado en `App.tsx:11-13` como `RouteErrorBoundary` (se resetea al cambiar de ruta). No hay Sentry/Bugsnag/LogRocket ni `window.onerror`/`unhandledrejection` en web ni landing.
- `playwright.config.ts:55`: `projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }]`. Emulación móvil sólo por `setViewportSize(375x812)` en `e2e/tasks.spec.ts:247,352,407` (sin `hasTouch`/`isMobile`, así que `hover:` y `pointer: coarse` se comportan como desktop).
- `.claude/hooks/post-edit-check.sh` (219 líneas, 11 chequeos: i18n, colores, radios, strings inline, shadcn, shared, pipeline, roles, plata, errores, E2E): **ninguno** cubre las reglas de "Cross-browsing — obligatorio" de CLAUDE.md (globals sueltos, `new Date('… ')`, `100vh`/`h-screen`).

### Inferences
- Fixes baratos: (1) un reporte mínimo de errores (`window.addEventListener('error'|'unhandledrejection')` + `componentDidCatch` → endpoint propio de la API con `navigator.userAgent`) daría visibilidad de crashes por navegador sin agregar un SaaS; (2) agregar al hook greps para `h-screen`/`min-h-screen`/`\[\d+vh\]` sin `dvh`, `new Date\(['"\`]`, `\.addEventListener\('change'` sobre `matchMedia` sin `addListener`, y `text-sm` en `CommandInput`/inputs; (3) un proyecto Playwright `Pixel 7` / `iPhone` emulado sobre Chromium (`devices['Pixel 7']` usa Chromium, compatible con la política "sin WebKit") con `hasTouch: true` para atrapar affordances sólo-hover.

## Resumen priorizado

| # | Severidad | Hallazgo | Dónde |
|---|---|---|---|
| 1 | Alta (visibilidad) | Sin monitoreo de errores: crashes por navegador invisibles | `components/error-boundary.tsx:44` |
| 2 | Media | Piso de navegadores no declarado; deps usan `toSorted`, `findLast`, `.at`, `Object.hasOwn`, `AbortSignal.timeout`, lookbehind | `vite.config.ts`, `dist/assets/*` |
| 3 | Media | remark-gfm con lookbehind rompe el chat en Safari < 16.4 | `components/chat/chat-markdown.tsx:4` |
| 4 | Media | Google Sign-In popup en WebViews in-app, sin detección | `lib/google-identity.ts:83` |
| 5 | Media | `localStorage` sin try/catch en sesión | `providers/auth-provider.tsx`, `lib/api-client.ts`, `lib/version-manager.ts` |
| 6 | Media | Borrar evidencia invisible pero tocable en táctil | `pages/projects/project-activities.tsx:726` |
| 7 | Media | Zoom iOS en buscador de combobox (14px) | `ui/command.tsx:76` vía `provider-combobox.tsx:108`, `option-picker.tsx:169` |
| 8 | Media-baja | `useIsMobile` sin guarda ni `addListener` (duplicado) | `hooks/use-mobile.ts:13`, `components/ui/use-mobile.tsx:13` |
| 9 | Media-baja | HEIC rechazado (Android) | `shared/src/types/material.ts:10`, `lib/material-photo.ts:18` |
| 10 | Baja | `env(safe-area-*)` sin `viewport-fit=cover` (valen 0) | `packages/web/index.html:7` + 9 componentes |
| 11 | Baja | `85vh`/`92vh` en drawer/diálogo | `ui/responsive-dialog.tsx:67`, `subscription/card-checkout-dialog.tsx:86` |
| 12 | Baja | `webcal://` mostrado en Android | `account/calendar-feed-card.tsx:122` |
| 13 | Baja | `field-sizing` sin soporte Safari/Firefox (no crece) | `ui/textarea.tsx:15`, `chat/chat-conversation.tsx:368` |
| 14 | Baja | Bio de Team sólo con hover en la landing | `landing/src/sections/Team.tsx:49-51` |
| 15 | Proceso | Hook no verifica ninguna regla de cross-browsing; E2E sin touch | `.claude/hooks/post-edit-check.sh`, `playwright.config.ts:55` |

Lo que ya está bien: guardas `typeof window.X` en todo el código propio (clipboard, share, matchMedia, ResizeObserver, randomUUID, scrollIntoView), `use-compact-toolbar.ts` con fallback `addListener`, fechas de día con `fromDayKey`/`toDayKey`, `h-dvh` con `@supports` en los layouts, safe-area pensada en todos los fijos inferiores, inputs base a 16px en móvil, scrollbars con fallback, popup de Stripe abierto antes del `await`, `revokeObjectURL` diferido, Web Share con fallback a descarga, `vite:preloadError` para chunks viejos, cookie de refresh first-party `lax`, y Tailwind 4.1 con fallbacks `@supports` y `-webkit-backdrop-filter` automáticos.
