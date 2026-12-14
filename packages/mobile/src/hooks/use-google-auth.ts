import { useCallback, useState } from 'react';
import { authApi } from '../api/auth';
import type { ApiContext } from '../api/client';
import { copy } from '../copy/es';
import { isApiError, messageOf } from '../lib/errors';
import { isGoogleSignInAvailable, requestGoogleIdToken } from '../lib/google-signin';
import type { Session } from '../lib/session';
import { publicConfigError, usePublicConfig } from './use-public-config';

type LinkReason = 'password' | 'invited' | 'otherGoogle';

const LINK_MESSAGE: Record<LinkReason, string> = {
  password: copy.google.linkRequired,
  invited: copy.google.linkInvited,
  otherGoogle: copy.google.linkOtherGoogle,
};

/** La salida que pide un `GOOGLE_LINK_REQUIRED`, o `null` si el error es otro. */
export function linkReason(error: unknown): LinkReason | null {
  if (!isApiError(error) || error.code !== 'GOOGLE_LINK_REQUIRED') return null;
  const reason = (error.details as { reason?: string } | undefined)?.reason;
  return reason === 'invited' || reason === 'otherGoogle' ? reason : 'password';
}

/** El correo con el que se crearía la cuenta, si el error es `GOOGLE_SIGNUP_REQUIRED`. */
export function signupEmail(error: unknown): string | null {
  if (!isApiError(error) || error.code !== 'GOOGLE_SIGNUP_REQUIRED') return null;
  const email = (error.details as { email?: unknown } | undefined)?.email;
  return typeof email === 'string' && email ? email : null;
}

export interface GoogleAuth {
  /** Todavía no se sabe si hay Google: el botón se reserva cargando. */
  checking: boolean;
  enabled: boolean;
  /** TEMPORAL: estado de las dos condiciones del botón. */
  diagnostic: string;
  pending: boolean;
  error: string | null;
  signup: { email: string } | null;
  start: () => Promise<void>;
  confirmSignup: () => Promise<void>;
  cancelSignup: () => void;
}

/**
 * Entrar con Google desde la app: el selector nativo da el ID token y la API
 * lo resuelve igual que en la web (ADR-005 §1). La credencial vive sólo en
 * memoria mientras se aceptan los Términos o se espera la contraseña.
 */
export function useGoogleAuth(
  api: ApiContext,
  {
    onSession,
    onLinkRequired,
  }: {
    onSession: (session: Session) => Promise<void> | void;
    /** Sólo en el login: si entra ahora con la contraseña, se conecta este Google. */
    onLinkRequired?: (credential: string) => void;
  },
): GoogleAuth {
  const publicConfig = usePublicConfig(api);
  const clientId = publicConfig.config?.googleLogin?.clientId ?? null;
  const nativeAvailable = isGoogleSignInAvailable();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signup, setSignup] = useState<{ email: string; credential: string } | null>(null);

  const handleError = useCallback(
    (cause: unknown, credential: string) => {
      const email = signupEmail(cause);
      if (email) {
        setSignup({ email, credential });
        return;
      }
      const reason = linkReason(cause);
      if (reason === 'password') onLinkRequired?.(credential);
      setError(reason ? LINK_MESSAGE[reason] : messageOf(cause, copy.google.failed));
    },
    [onLinkRequired],
  );

  const start = useCallback(async () => {
    if (!clientId) return;
    setError(null);
    setSignup(null);
    setPending(true);
    let credential: string | null = null;
    try {
      credential = await requestGoogleIdToken(clientId);
      if (!credential) return; // la persona cerró el selector
      await onSession(await authApi.google(api, credential));
    } catch (cause) {
      if (credential) handleError(cause, credential);
      else setError(messageOf(cause, copy.google.failed));
    } finally {
      setPending(false);
    }
  }, [api, clientId, handleError, onSession]);

  const confirmSignup = useCallback(async () => {
    if (!signup) return;
    setPending(true);
    setError(null);
    try {
      await onSession(await authApi.google(api, signup.credential, true));
      setSignup(null);
    } catch (cause) {
      setSignup(null);
      setError(messageOf(cause, copy.google.failed));
    } finally {
      setPending(false);
    }
  }, [api, onSession, signup]);

  return {
    checking: nativeAvailable && publicConfig.status === 'loading',
    enabled: nativeAvailable && Boolean(clientId),
    // TEMPORAL: quitar cuando se sepa por qué falta el botón.
    diagnostic: [
      `módulo: ${nativeAvailable ? 'sí' : 'no'}`,
      `config: ${publicConfig.status}`,
      `client id: ${clientId ? 'sí' : 'no'}`,
      publicConfigError && `error: ${publicConfigError}`,
    ]
      .filter(Boolean)
      .join(' · '),
    pending,
    error,
    signup: signup ? { email: signup.email } : null,
    start,
    confirmSignup,
    cancelSignup: () => setSignup(null),
  };
}
