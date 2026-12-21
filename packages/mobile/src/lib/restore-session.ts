import { authApi } from '../api/auth';
import type { MobileConfig } from './config';
import { isApiError } from './errors';
import { isAccessExpired } from './jwt';
import { sessionCapExceeded } from './session-cap';
import { clearStoredSession, loadSession, saveSession, type Session } from './session';

export { SESSION_DURATION_MS, sessionCapExceeded } from './session-cap';

/**
 * Sesión guardada, lista para el WebView. `null` si no hay o ya no sirve.
 * Si el access venció y no hay red, lanza: la sesión sigue en el llavero
 * y la pantalla puede reintentar sin pedir la contraseña.
 */
export async function restoreSession(config: MobileConfig): Promise<Session | null> {
  const stored = await loadSession();
  if (!stored) return null;

  if (sessionCapExceeded(stored.sessionStart)) {
    await clearStoredSession().catch(() => undefined);
    return null;
  }

  if (!isAccessExpired(stored.accessToken)) return stored;

  try {
    const renewed = await authApi.refresh(config, stored.refreshToken, stored.sessionStart);
    await saveSession(renewed);
    return renewed;
  } catch (error) {
    if (isApiError(error) && (error.status === 401 || error.status === 403)) {
      await clearStoredSession().catch(() => undefined);
      return null;
    }
    throw error;
  }
}
