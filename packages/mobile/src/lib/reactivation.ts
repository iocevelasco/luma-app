import { Alert } from 'react-native';
import { authApi } from '../api/auth';
import type { ApiContext } from '../api/client';
import { copy } from '../copy/es';
import { isApiError, messageOf } from './errors';
import type { Session } from './session';

interface Details {
  reactivationToken: string;
  purgeAt: string;
}

/** Los datos del error `ACCOUNT_DEACTIVATED`, o `null` si es otro. */
export function deactivatedDetails(error: unknown): Details | null {
  if (!isApiError(error) || error.code !== 'ACCOUNT_DEACTIVATED') return null;
  const details = error.details as Details | undefined;
  return details?.reactivationToken ? details : null;
}

/**
 * Quien se dio de baja y vuelve a entrar: se le ofrece reactivar. Devuelve
 * `true` si el error era ese (la pantalla no muestra otro aviso).
 */
export function offerReactivation(
  api: ApiContext,
  error: unknown,
  onSession: (session: Session) => Promise<void> | void,
): boolean {
  const details = deactivatedDetails(error);
  if (!details) return false;
  const date = new Date(details.purgeAt).toLocaleDateString('es', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  Alert.alert(copy.reactivate.title, copy.reactivate.body(date), [
    { text: copy.reactivate.cancel, style: 'cancel' },
    {
      text: copy.reactivate.confirm,
      onPress: () => {
        authApi
          .reactivate(api, details.reactivationToken)
          .then(onSession)
          .catch((cause: unknown) => Alert.alert(messageOf(cause, copy.reactivate.failed)));
      },
    },
  ]);
  return true;
}
