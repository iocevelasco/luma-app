import type { ClientErrorKind, ClientErrorReportInput } from '@luma/shared';
import { sendClientErrorReport } from '@/api/client-errors';

/**
 * Manda a la API los errores que el navegador ve y que de otro modo quedarían
 * en una consola que nadie mira (un crash que sólo pasa en Safari, en una
 * WebView, en un Android viejo). Se leen en los logs: `type: "client_error"`.
 *
 * - Tope por página y sin repetir el mismo mensaje: un error en un loop no
 *   llena los logs.
 * - Descarta lo que no es nuestro: scripts de otro origen ("Script error."),
 *   extensiones del navegador y el aviso benigno de ResizeObserver.
 * - Nada de la persona: el path va sin query ni hash (ahí viajan tokens).
 */
const MAX_REPORTS_PER_PAGE = 10;

const IGNORED_MESSAGES = [
  /^Script error\.?$/i,
  /ResizeObserver loop/i,
  // Un chunk viejo tras un deploy: la app ya recarga sola (`vite:preloadError` en use-version-check).
  /Failed to fetch dynamically imported module|Importing a module script failed/i,
];
const IGNORED_SOURCES = /(chrome|moz|safari(-web)?)-extension:\/\//;

const sent = new Set<string>();

export interface ErrorReportInput {
  kind: ClientErrorKind;
  error: unknown;
}

function describe(error: unknown): { message: string; stack?: string } {
  if (error instanceof Error) return { message: `${error.name}: ${error.message}`, stack: error.stack };
  if (typeof error === 'string') return { message: error };
  try {
    return { message: JSON.stringify(error) ?? String(error) };
  } catch {
    return { message: String(error) };
  }
}

/** El reporte listo para mandar, o `null` si no corresponde mandarlo. Exportado para tests. */
export function buildErrorReport({ kind, error }: ErrorReportInput): ClientErrorReportInput | null {
  const { message, stack } = describe(error);
  if (!message || IGNORED_MESSAGES.some((pattern) => pattern.test(message))) return null;
  if (stack && IGNORED_SOURCES.test(stack)) return null;
  if (sent.size >= MAX_REPORTS_PER_PAGE || sent.has(message)) return null;
  sent.add(message);

  return {
    kind,
    message,
    stack,
    path: window.location.pathname,
    version: import.meta.env.VITE_APP_VERSION || 'dev',
    buildTime: import.meta.env.VITE_APP_BUILD_TIME,
    userAgent: navigator.userAgent ?? '',
  };
}

export function reportError(input: ErrorReportInput): void {
  // En desarrollo el error ya está en la consola de quien lo escribió.
  if (!import.meta.env.PROD) return;
  const report = buildErrorReport(input);
  if (report) sendClientErrorReport(report);
}

/** Sólo para tests: vacía el registro de lo ya mandado. */
export function resetErrorReporter(): void {
  sent.clear();
}

let installed = false;

/** Escucha los errores sin atrapar de toda la página. Se llama una vez, en `main.tsx`. */
export function installErrorReporter(): void {
  if (installed || typeof window.addEventListener !== 'function') return;
  installed = true;
  window.addEventListener('error', (event) => {
    if (event.filename && IGNORED_SOURCES.test(event.filename)) return;
    reportError({ kind: 'error', error: event.error ?? event.message });
  });
  window.addEventListener('unhandledrejection', (event) => {
    reportError({ kind: 'unhandledrejection', error: event.reason });
  });
}
