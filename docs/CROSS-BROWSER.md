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

## Pantallas de iPhone, fotos y calendario

- **`viewport-fit=cover`** (`index.html`): la página llega a los bordes. El
  `body` suma `env(safe-area-inset-left/right)` y cada fijo suma el suyo
  (`bottom-[calc(…+env(safe-area-inset-bottom))]`,
  `right-[max(1rem,env(safe-area-inset-right))]`). Un fijo nuevo pegado a un
  borde lleva su inset.
- **Drawer móvil** (`ui/responsive-dialog.tsx`): `max-h-[85dvh]` con `85vh` de fallback.
- **Fotos HEIC/HEIF** (`lib/heic-image.ts`): en fotos de materiales, evidencia y
  chat se pasan a JPG en el navegador si sabe abrirlas (Safari); si no (Chrome,
  Firefox), un aviso propio (`common.heicPhoto`). Los comprobantes las rechazan
  con su aviso (`isHeicFile` / `sniffIsHeic` en `@luma/shared`). El `accept`
  sigue sin HEIC: así iOS las convierte a JPG solo al elegirlas.
- **Feed de calendario**: `webcal://` no tiene quien lo abra en Android, así que
  el botón dice para qué apps es (Apple, Outlook); en Android queda "Añadir a
  Google Calendar" o copiar la URL.
- **Textarea que crece**: `field-sizing-content` falta en Safari < 26.2 y
  Firefox; `useAutosizeFallback` lo hace a mano con `scrollHeight` (en `ui/textarea`
  y el chat). Un textarea propio con `field-sizing-content` usa el mismo hook.

## Prueba manual antes de cada release a `main`

Los E2E corren sólo en Chromium (no se instala WebKit). Contra stage, en un
iPhone real con Safari y en un Android de gama media con Chrome:

1. Login con contraseña y con Google; abrir el enlace de activación desde WhatsApp.
2. Abrir el mismo enlace desde Instagram: debe verse el aviso, no el botón de Google.
3. Crear un gasto con fecha y monto con coma decimal; subir una foto de la cámara
   (y, en Android, una HEIC desde Archivos: aviso, no error genérico).
4. Abrir un diálogo/drawer con el teclado arriba: el botón de guardar se alcanza.
5. Tocar un buscador de combobox: la página no hace zoom.
6. Cronograma (Gantt) y Tablero: abrir, desplazar, mover una tarea.
7. Descargar un PDF y un CSV.
8. Dejar la pestaña en segundo plano 10 minutos y volver: la sesión sigue.
9. iPhone de costado: nada queda debajo de la isla; un textarea largo crece.
10. Consola sin errores (Safari: Web Inspector conectado por cable desde un Mac).
