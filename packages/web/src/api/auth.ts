import type {
  AccountClosureInput,
  AccountClosurePreview,
  RetentionAccepted,
  ApiResponse,
  AuthResponse,
  AuthUser,
  ChangeEmailRequest,
  ChangePasswordRequest,
  ForgotPasswordRequest,
  GoogleAuthRequestInput,
  GoogleLinkRequestInput,
  GoogleUnlinkRequestInput,
  LoginCredentials,
  RegisterCredentials,
  ResetPasswordRequest,
  SetPasswordRequest,
} from '@luma/shared';
import { apiClient } from '@/lib/api-client';

/**
 * Capa 1: funciones que hablan con la API y lanzan si falla.
 *
 * Los componentes nunca importan esto ni `apiClient`: consumen los hooks de
 * `src/hooks/auth`, que le agregan caché, deduplicación y estados de carga.
 *
 * Todo lo que se usa en una pantalla pública va con `skipAuth: true`: sin eso un
 * 401 dispara `handleUnauthorized` y patea a /login desde, por ejemplo,
 * /reset-password.
 *
 * `apiClient` devuelve el sobre entero (`{ success, data, message }`). El
 * desempaquetado se hace acá y no en los hooks: así el resto de la app trabaja
 * con el dato y no con la forma del transporte.
 */

async function unwrap<T>(request: Promise<ApiResponse<T>>): Promise<T> {
  const response = await request;
  if (!response.success || response.data === undefined) {
    throw new Error(response.error ?? 'Respuesta inesperada de la API');
  }
  return response.data;
}

/** Endpoints que sólo devuelven un mensaje: el dato está en `message`. */
async function unwrapMessage(request: Promise<ApiResponse<unknown>>): Promise<string> {
  const response = await request;
  if (!response.success) {
    throw new Error(response.error ?? 'Respuesta inesperada de la API');
  }
  return response.message ?? '';
}
export const authApi = {
  login: (credentials: LoginCredentials) =>
    unwrap<AuthResponse>(
      apiClient.post('/api/auth/login', credentials, { skipAuth: true }),
    ),

  register: (credentials: RegisterCredentials) =>
    unwrap<{ user: AuthUser }>(
      apiClient.post('/api/auth/register', credentials, { skipAuth: true }),
    ),

  /** Entrar o registrarse con Google: el mismo pedido desde `/login` y `/register`. */
  google: (payload: GoogleAuthRequestInput) =>
    unwrap<AuthResponse>(apiClient.post('/api/auth/google', payload, { skipAuth: true })),

  linkGoogle: (payload: GoogleLinkRequestInput) =>
    unwrap<{ user: AuthUser }>(apiClient.post('/api/auth/google/link', payload)),

  unlinkGoogle: (payload: GoogleUnlinkRequestInput) =>
    unwrap<{ user: AuthUser }>(apiClient.delete('/api/auth/google/link', { body: JSON.stringify(payload) })),

  logout: () => unwrapMessage(apiClient.post('/api/auth/logout', {})),

  /** Baja autoservicio: qué pasa si se da de baja y si hay oferta de retención. */
  closurePreview: () => unwrap<AccountClosurePreview>(apiClient.get('/api/auth/closure')),

  acceptRetention: () =>
    unwrap<RetentionAccepted>(apiClient.post('/api/auth/closure/retention', {})),

  closeAccount: (payload: AccountClosureInput) =>
    unwrap<{ closed: true }>(apiClient.post('/api/auth/closure', payload)),

  /** Público: con el token del error `ACCOUNT_DEACTIVATED`. */
  reactivate: (token: string) =>
    unwrap<AuthResponse>(apiClient.post('/api/auth/reactivate', { token }, { skipAuth: true })),

  me: () => unwrap<{ user: AuthUser }>(apiClient.get('/api/auth/me')),

  acceptTerms: () =>
    unwrap<{ user: AuthUser }>(apiClient.post('/api/auth/accept-terms', { acceptedTerms: true })),

  forgotPassword: (payload: ForgotPasswordRequest) =>
    unwrapMessage(apiClient.post('/api/auth/forgot-password', payload, { skipAuth: true })),

  resetPassword: (payload: ResetPasswordRequest) =>
    unwrapMessage(apiClient.post('/api/auth/reset-password', payload, { skipAuth: true })),

  setPassword: (payload: SetPasswordRequest) =>
    unwrap<AuthResponse>(
      apiClient.post('/api/auth/set-password', payload, { skipAuth: true }),
    ),

  verifyEmail: (token: string) =>
    unwrapMessage(
      apiClient.get(`/api/auth/verify-email?token=${encodeURIComponent(token)}`, {
        skipAuth: true,
      }),
    ),

  resendVerification: (email: string) =>
    unwrapMessage(
      apiClient.post('/api/auth/resend-verification', { email }, { skipAuth: true }),
    ),

  changePassword: (payload: ChangePasswordRequest) =>
    unwrapMessage(apiClient.post('/api/auth/change-password', payload)),

  changeEmail: (payload: ChangeEmailRequest) =>
    unwrapMessage(apiClient.post('/api/auth/change-email', payload)),

  confirmEmailChange: (token: string) =>
    unwrapMessage(
      apiClient.get(`/api/auth/confirm-email-change?token=${encodeURIComponent(token)}`, {
        skipAuth: true,
      }),
    ),
};
