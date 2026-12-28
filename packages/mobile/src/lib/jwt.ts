/**
 * Lee el `exp` del access token sin verificar la firma. La firma la comprueba
 * la API; acá sólo hace falta saber si conviene renovar antes de abrir el WebView.
 */
export function isAccessExpired(token: string, now = Date.now()): boolean {
  const exp = readExp(token);
  if (exp == null) return true;
  return now >= exp * 1000;
}

function readExp(token: string): number | null {
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const decoded = JSON.parse(globalThis.atob(padded)) as { exp?: unknown };
    return typeof decoded.exp === 'number' ? decoded.exp : null;
  } catch {
    return null;
  }
}
