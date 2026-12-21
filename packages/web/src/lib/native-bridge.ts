/**
 * Puente con la app nativa. `ReactNativeWebView` lo inyecta el WebView;
 * en el navegador no existe y estas llamadas no hacen nada.
 */
export const NATIVE_SESSION_ENDED = 'session-ended';
export const NATIVE_SESSION_REFRESHED = 'session-refreshed';

declare global {
  interface Window {
    ReactNativeWebView?: {
      postMessage: (message: string) => void;
    };
  }
}

function postToNative(message: Record<string, string>): void {
  const bridge = window.ReactNativeWebView;
  if (!bridge) return;
  bridge.postMessage(JSON.stringify(message));
}

/** La sesión de la web se cerró: la app tiene que volver a su login. */
export function notifyNativeSessionEnded(): void {
  postToNative({ type: NATIVE_SESSION_ENDED });
}

/** La web renovó el access token: la app lo guarda para el próximo arranque. */
export function notifyNativeSessionRefreshed(accessToken: string): void {
  postToNative({ type: NATIVE_SESSION_REFRESHED, accessToken });
}
