import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import './index.css';
import i18n from './i18n/config';
import App from './App';
import { legacyLegalPath, legalRoute } from './lib/paths';
import { initAnalytics } from '@shared/analytics/ga';

const legacy = legacyLegalPath(window.location.pathname);
if (legacy) {
  window.location.replace(`${legacy}${window.location.search}${window.location.hash}`);
} else {
  // Página por carga: GA manda la vista sola (con la URL ya limpia).
  initAnalytics(import.meta.env.VITE_GA_MEASUREMENT_ID, { sendPageView: true });

  const route = legalRoute(window.location.pathname) ?? 'home';
  const container = document.getElementById('root')!;
  const app = (
    <StrictMode>
      <App route={route} />
    </StrictMode>
  );

  // El HTML viene prerenderizado en castellano (`scripts/prerender.mjs`). Si la
  // persona lee en otro idioma, hidratar daría un desajuste en cada texto: se
  // renderiza de cero sobre el mismo contenedor.
  const prerendered = container.hasChildNodes();
  if (prerendered && i18n.language === 'es') hydrateRoot(container, app);
  else createRoot(container).render(app);
}
