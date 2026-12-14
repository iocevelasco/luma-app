import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { trackPageView } from '@shared/analytics/ga';

/**
 * Una vista de página de GA por cambio de ruta. Sólo la ruta: cambiar la query
 * o el hash (filtros, pestañas) no es otra pantalla. `trackPageView` limpia la
 * URL (ids, tokens) antes de mandarla.
 */
export function AnalyticsPageViews() {
  const { pathname } = useLocation();

  useEffect(() => {
    trackPageView(window.location.href);
  }, [pathname]);

  return null;
}
