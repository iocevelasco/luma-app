# Cross-browser: piso, reglas y prueba manual

Las reglas cortas están en `CLAUDE.md` (Cross-browsing). Acá, el porqué y la
prueba de cada release. Investigación completa: `reports/Compatibilidad cross browsing app web.md`.

## Piso de navegadores

| Motor | Versión mínima |
|---|---|
| Safari / iOS | 16.4 |
| Chrome / Edge / Samsung Internet (Chromium) | 111 |
| Firefox | 114 (128 para el CSS completo) |

- Lo fija **Tailwind v4** (`@property`, `color-mix()`, cascade layers): por debajo
  la pantalla carga pero se dibuja mal. Coincide con Baseline "widely available"
  a 2026-01-01.
- Vive en `shared/browser-targets.ts` y es el `build.target` de web y landing.
  Vite sólo baja **sintaxis**: una API que falta se detecta en el código
  (`typeof window.X === 'function'`) con su fallback en el mismo commit.
- Algunas dependencias ya exigen ese piso (lookbehind en `remark-gfm`,
  `toSorted`/`findLast` en SVAR Gantt, `AbortSignal.timeout` en react-aria).
  Stripe Embedded Checkout pide Safari/iOS 17.
- Una feature "newly available" en Baseline se usa sólo con detección o
  `@supports`; una "limited availability", nunca sin fallback.

## Qué ya resuelve el código

- **Storage**: la sesión lee y escribe con `safeStorage` (`lib/safe-storage.ts`):
  con el storage bloqueado (datos de sitios bloqueados, WebViews) sigue en memoria
  en vez de dejar la app en blanco.
- **Navegadores in-app** (`lib/in-app-browser.ts`): Instagram, Facebook, TikTok y
  las WebViews de Android. Google rechaza ahí su inicio de sesión
  (`disallowed_useragent`), así que el botón se cambia por un aviso para abrir el
  enlace en Safari o Chrome. Es la **única** detección por user-agent permitida:
  no hay API de capacidad para esto. WhatsApp y Gmail abren en el navegador del
  sistema y no entran.
- **Alto de pantalla**: `h-screen supports-[height:100dvh]:h-dvh` (lo revisa el hook).
- **Zoom de iOS**: todo input a 16px en móvil (`text-base md:text-sm`). `Input` y
  `Textarea` ya lo traen; `CommandInput` no, se pasa por `className`.
- **Táctil**: `hover:` de Tailwind v4 sólo aplica con `@media (hover: hover)`. Un
  botón `opacity-0` que aparece con hover queda invisible pero tocable en un
  teléfono: escondelo sólo en dispositivos con hover
  (`[@media(hover:hover)]:opacity-0 group-hover:opacity-100`).
- **Errores del cliente** (`lib/error-reporter.ts` → `POST /api/public/client-errors`):
  los `error`/`unhandledrejection` de la página y lo que atrapa el `ErrorBoundary`
  salen como una línea JSON en el log de la API. En Coolify se buscan con
  `client_error`. Sin IP ni persona; el path va sin query (tokens). Máximo 10 por
  página, sin repetir, y un límite de 20 por IP cada 15 minutos. El stack llega
  minificado: se lee con los sourcemaps de esa versión.
- ESLint frena `requestIdleCallback`/`cancelIdleCallback` sueltos y
  `new Date('YYYY-MM-DD HH:mm')`.

## Pendientes conocidos

- `ui/responsive-dialog.tsx` usa `max-h-[85vh]` en el drawer móvil (adaptador de
  `components/ui/`: se cambia al migrarlo).
- `viewport-fit=cover` no está en `index.html`: los `env(safe-area-inset-*)` valen
  0. Agregarlo exige revisar también los fijos superiores y laterales.
- Fotos HEIC/HEIF (Android con HEIF activado) se rechazan como tipo inválido.
- El enlace `webcal://` del feed de calendario no tiene handler en Android.
- `field-sizing: content` no existe en Safari < 26.2 ni Firefox: el textarea no crece (no rompe).

## Prueba manual antes de cada release a `main`

Los E2E corren sólo en Chromium (no se instala WebKit). Contra stage, en un
iPhone real con Safari y en un Android de gama media con Chrome:

1. Login con contraseña y con Google; abrir el enlace de activación desde WhatsApp.
2. Abrir el mismo enlace desde Instagram: debe verse el aviso, no el botón de Google.
3. Crear un gasto con fecha y monto con coma decimal; subir una foto de la cámara.
4. Abrir un diálogo/drawer con el teclado arriba: el botón de guardar se alcanza.
5. Tocar un buscador de combobox: la página no hace zoom.
6. Cronograma (Gantt) y Tablero: abrir, desplazar, mover una tarea.
7. Descargar un PDF y un CSV.
8. Dejar la pestaña en segundo plano 10 minutos y volver: la sesión sigue.
9. Consola sin errores (Safari: Web Inspector conectado por cable desde un Mac).
