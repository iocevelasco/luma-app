/**
 * Google Analytics 4 para la landing y la SPA: **una sola implementación**.
 *
 * - Sin `VITE_GA_MEASUREMENT_ID` no se carga nada (local, CI, E2E).
 * - Consent Mode v2: GA arranca con todo denegado. Hasta que la persona acepta
 *   en el banner no escribe cookies; sólo manda pings sin identificador. Los
 *   permisos de publicidad quedan denegados siempre: Luma no hace publicidad
 *   (Política de Privacidad, "Lo que nos comprometemos a no hacer").
 * - La elección vive en `localStorage` del origen. Landing (`/home`) y SPA
 *   (`/app`) comparten dominio, así que se elige una vez para las dos.
 * - Nunca sale un dato de la persona ni de una obra: la URL se limpia con
 *   `sanitizeLocation` (ids → `:id`, sin query salvo `utm_*`, sin hash). Los
 *   enlaces de activar cuenta o recuperar contraseña llevan el token en la
 *   query; sin esa limpieza llegaría a Google.
 *
 * Sin dependencias ni build, como el resto de `shared/`.
 */

export type AnalyticsConsent = 'granted' | 'denied';

export const ANALYTICS_CONSENT_KEY = 'luma.analytics-consent';

/** Avisa a los banners abiertos cuando la elección cambia en otra parte. */
export const ANALYTICS_CONSENT_EVENT = 'luma:analytics-consent';

const GTAG_SRC = 'https://www.googletagmanager.com/gtag/js';

type Gtag = (...args: unknown[]) => void;

interface GaWindow extends Window {
  dataLayer?: unknown[];
  gtag?: Gtag;
}

let measurementId: string | null = null;

function gaWindow(): GaWindow | null {
  return typeof window === 'undefined' ? null : (window as GaWindow);
}

/** Lo que la persona eligió, o `null` si todavía no contestó. */
export function readAnalyticsConsent(): AnalyticsConsent | null {
  try {
    const value = window.localStorage.getItem(ANALYTICS_CONSENT_KEY);
    return value === 'granted' || value === 'denied' ? value : null;
  } catch {
    // Navegación privada o almacenamiento bloqueado: se vuelve a preguntar.
    return null;
  }
}

/** `true` si hay un id configurado: sin él no tiene sentido mostrar el banner. */
export function isAnalyticsEnabled(): boolean {
  return measurementId !== null;
}

const ID_SEGMENT = /^(?:[0-9a-f]{24}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[A-Za-z0-9_-]{32,})$/i;

/**
 * Ruta sin identificadores, query ni hash. Se conservan sólo los `utm_*`, que
 * es lo que GA necesita para atribuir campañas.
 */
export function sanitizeLocation(href: string): string {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return '';
  }
  const path = url.pathname
    .split('/')
    .map((segment) => (ID_SEGMENT.test(segment) || /\.ics$/i.test(segment) ? ':id' : segment))
    .join('/');
  const utm = new URLSearchParams();
  url.searchParams.forEach((value, key) => {
    if (key.startsWith('utm_')) utm.append(key, value);
  });
  const query = utm.toString();
  return `${url.origin}${path}${query ? `?${query}` : ''}`;
}

function clearGaCookies(): void {
  const host = window.location.hostname;
  const domains = ['', host, `.${host}`, `.${host.split('.').slice(-2).join('.')}`];
  document.cookie.split(';').forEach((cookie) => {
    const name = cookie.split('=')[0]?.trim();
    if (!name || !name.startsWith('_ga')) return;
    domains.forEach((domain) => {
      document.cookie = `${name}=; Max-Age=0; path=/${domain ? `; domain=${domain}` : ''}`;
    });
  });
}

/**
 * Carga gtag.js con el consentimiento por defecto. Idempotente.
 *
 * `sendPageView: false` para la SPA: el router manda cada vista con
 * `trackPageView`; la landing es una página por carga y deja que GA la mande.
 */
export function initAnalytics(id: string | undefined, options: { sendPageView: boolean }): void {
  const w = gaWindow();
  const cleanId = id?.trim();
  if (!w || !cleanId || measurementId) return;
  measurementId = cleanId;

  w.dataLayer = w.dataLayer ?? [];
  // gtag.js lee `arguments`, no un array: tiene que ser una función clásica.
  w.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer!.push(arguments);
  };

  w.gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: readAnalyticsConsent() === 'granted' ? 'granted' : 'denied',
  });
  w.gtag('js', new Date());
  w.gtag('config', cleanId, {
    send_page_view: options.sendPageView,
    page_location: sanitizeLocation(w.location.href),
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });

  const script = document.createElement('script');
  script.async = true;
  script.src = `${GTAG_SRC}?id=${encodeURIComponent(cleanId)}`;
  document.head.appendChild(script);
}

/** Guarda la elección del banner y se la pasa a GA en el momento. */
export function setAnalyticsConsent(consent: AnalyticsConsent): void {
  try {
    window.localStorage.setItem(ANALYTICS_CONSENT_KEY, consent);
  } catch {
    // Sin almacenamiento vale para esta visita y se vuelve a preguntar.
  }
  gaWindow()?.gtag?.('consent', 'update', { analytics_storage: consent });
  if (consent === 'denied') clearGaCookies();
  window.dispatchEvent(new CustomEvent(ANALYTICS_CONSENT_EVENT, { detail: consent }));
}

/**
 * Vuelve a preguntar: el enlace "Preferencias de cookies". Retirar el
 * consentimiento tiene que ser tan fácil como darlo.
 */
export function reopenAnalyticsConsent(): void {
  try {
    window.localStorage.removeItem(ANALYTICS_CONSENT_KEY);
  } catch {
    // Nada guardado que borrar.
  }
  window.dispatchEvent(new CustomEvent(ANALYTICS_CONSENT_EVENT, { detail: null }));
}

/** Vista de página de la SPA. La URL se limpia antes de salir. */
export function trackPageView(href: string = window.location.href): void {
  const w = gaWindow();
  if (!w?.gtag || !measurementId) return;
  w.gtag('event', 'page_view', { page_location: sanitizeLocation(href) });
}
