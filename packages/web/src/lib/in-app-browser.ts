/**
 * ¿Es un navegador embebido en otra app (Instagram, Facebook, TikTok, una
 * WebView de Android…)?
 *
 * Es la única detección por user-agent permitida (CLAUDE.md, Cross-browsing):
 * no hay API que diga "estoy dentro de una WebView", y Google rechaza su
 * inicio de sesión ahí (`disallowed_useragent`). El botón de Google se cambia
 * por un aviso para abrir el enlace en Safari o Chrome; la contraseña sigue.
 *
 * WhatsApp y Gmail abren los enlaces en el navegador del sistema (Custom Tabs /
 * SFSafariViewController), que no son WebViews: no entran acá.
 */
const IN_APP_TOKENS = [
  /\bInstagram\b/i,
  /\bFBAN\/|\bFBAV\/|\bFB_IAB\b|\bFBIOS\b/,
  /\bMessenger\b.*\bFBAV|\[FBAN/,
  /\bLine\//,
  /\bTikTok\b|\bmusical_ly\b|\bBytedanceWebview\b/i,
  /\bLinkedInApp\b/,
  /\bSnapchat\b/,
  /\bTwitter\b/,
  // WebView genérica de Android: "; wv)" en el bloque de plataforma.
  /;\s?wv\)/,
];

export function isInAppBrowser(userAgent: string): boolean {
  return IN_APP_TOKENS.some((token) => token.test(userAgent));
}

export function currentIsInAppBrowser(): boolean {
  return typeof navigator !== 'undefined' && isInAppBrowser(navigator.userAgent ?? '');
}
