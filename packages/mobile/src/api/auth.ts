import { ApiError } from '../lib/errors';
import type { Session } from '../lib/session';
import { request, type ApiContext } from './client';

interface SessionPayload {
  accessToken?: string;
  refreshToken?: string;
  user?: unknown;
}

/** Lo que vuelve de login y de Google: la app necesita el refresh para el WebView. */
function toSession(data: SessionPayload | undefined): Session {
  if (!data?.accessToken || !data.refreshToken || !data.user) {
    throw new ApiError('La respuesta de acceso está incompleta.', 200);
  }
  return {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    user: data.user,
    sessionStart: Date.now().toString(),
  };
}

export interface PublicConfig {
  googleLogin: { clientId: string } | null;
}

export const authApi = {
  publicConfig: (api: ApiContext) => request<PublicConfig>(api, '/public/config'),

  login: async (api: ApiContext, email: string, password: string) =>
    toSession(
      await request<SessionPayload>(api, '/auth/login', {
        body: { email: email.trim(), password },
      }),
    ),

  /**
   * Renueva el par cuando el access ya venció. El refresh va en el cuerpo:
   * el fetch nativo no tiene la cookie httpOnly del WebView.
   * `sessionStart` se conserva: renovar no reinicia el tope de 30 días.
   */
  refresh: async (api: ApiContext, refreshToken: string, sessionStart: string) => {
    const session = toSession(
      await request<SessionPayload>(api, '/auth/refresh', {
        body: { refreshToken },
      }),
    );
    return { ...session, sessionStart };
  },

  register: (
    api: ApiContext,
    values: { name: string; email: string; password: string },
  ) =>
    request<{ user: unknown }>(api, '/auth/register', {
      body: {
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
        acceptedTerms: true,
      },
    }),

  /** `GOOGLE_SIGNUP_REQUIRED` y `GOOGLE_LINK_REQUIRED` llegan como `ApiError`. */
  google: async (api: ApiContext, credential: string, acceptedTerms?: true) =>
    toSession(
      await request<SessionPayload>(api, '/auth/google', {
        body: { credential, ...(acceptedTerms && { acceptedTerms }) },
      }),
    ),

  /** Conectar Google tras entrar con la contraseña (ADR-005 §1.12). */
  linkGoogle: (api: ApiContext, accessToken: string, credential: string, password: string) =>
    request<unknown>(api, '/auth/google/link', {
      body: { credential, password },
      accessToken,
    }),

  /** Con el token del error `ACCOUNT_DEACTIVATED`: reactiva y abre sesión. */
  reactivate: async (api: ApiContext, token: string) =>
    toSession(await request<SessionPayload>(api, '/auth/reactivate', { body: { token } })),

  forgotPassword: (api: ApiContext, email: string) =>
    request<unknown>(api, '/auth/forgot-password', { body: { email: email.trim() } }),

  resendVerification: (api: ApiContext, email: string) =>
    request<unknown>(api, '/auth/resend-verification', { body: { email: email.trim() } }),
};

