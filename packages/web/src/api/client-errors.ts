import { getApiBaseUrl, type ClientErrorReportInput } from '@luma/shared';

/**
 * Capa 1 del reporte de errores. No pasa por `apiClient` a propósito: corre
 * cuando la app ya se rompió, no lleva sesión (un 401 no debe patear a /login)
 * y tiene que salir aunque la pestaña se esté cerrando.
 */
function endpoint(): string {
  const envUrl = import.meta.env?.VITE_API_BASE_URL as string | undefined;
  return `${envUrl || getApiBaseUrl(envUrl)}/api/public/client-errors`;
}

export function sendClientErrorReport(report: ClientErrorReportInput): void {
  const body = JSON.stringify(report);
  try {
    if (typeof navigator.sendBeacon === 'function') {
      const queued = navigator.sendBeacon(endpoint(), new Blob([body], { type: 'application/json' }));
      if (queued) return;
    }
    void fetch(endpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
      credentials: 'omit',
    }).catch(() => {});
  } catch {
    // Reportar nunca puede romper la página.
  }
}
