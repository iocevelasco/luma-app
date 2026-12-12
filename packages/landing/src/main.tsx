import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './i18n/config';
import App from './App';
import { legacyLegalPath } from './lib/paths';
import { initAnalytics } from '@shared/analytics/ga';

const legacy = legacyLegalPath(window.location.pathname);
if (legacy) {
  window.location.replace(`${legacy}${window.location.search}${window.location.hash}`);
} else {
  // Página por carga: GA manda la vista sola (con la URL ya limpia).
  initAnalytics(import.meta.env.VITE_GA_MEASUREMENT_ID, { sendPageView: true });
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
