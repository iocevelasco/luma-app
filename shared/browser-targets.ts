/**
 * Piso de navegadores de la SPA y la landing (detalle en docs/CROSS-BROWSER.md).
 *
 * Es el de Tailwind v4 (`@property`, `color-mix()`, cascade layers): por debajo
 * la pantalla carga pero se dibuja mal. Coincide con Baseline "widely
 * available" a 2026-01-01. Va como `build.target` de Vite, que sólo baja
 * sintaxis: una API que falta se detecta y se resuelve en el código.
 */
export const BROWSER_TARGETS = ['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4'];
