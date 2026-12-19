import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { BROWSER_TARGETS } from '../../shared/browser-targets';

/** El build sigue en `/home`, pero `/legal/*` tiene que abrir la misma SPA. */
function legalRoutes(): Plugin {
  return {
    name: 'luma-legal-routes',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const url = req.url ?? '';
        const pathname = url.split('?')[0] ?? '';
        if (pathname === '/legal' || pathname.startsWith('/legal/')) {
          const query = url.includes('?') ? url.slice(url.indexOf('?')) : '';
          req.url = `/home/${query}`;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [legalRoutes(), react()],
  base: '/home',
  // Cuándo se armó la landing: el HTML prerenderizado decide con esto si trae la promo.
  define: { __LANDING_BUILT_AT__: JSON.stringify(Date.now()) },
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, '../../shared'),
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    // Piso de navegadores (docs/CROSS-BROWSER.md): el mismo de Tailwind v4.
    target: BROWSER_TARGETS,
  },
  server: {
    port: 5174,
    proxy: {
      '/api': {
        target: 'http://localhost:6170',
        changeOrigin: true,
      },
    },
  },
});
