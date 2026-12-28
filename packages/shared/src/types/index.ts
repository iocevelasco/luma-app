/**
 * Tipos compartidos entre la API y el frontend.
 *
 * Acá sólo vive lo que ambos lados necesitan hablar: sesión, usuario y el sobre
 * de respuesta de la API. El dominio del producto no pertenece a este paquete
 * hasta que dos paquetes lo necesiten al mismo tiempo.
 */

export type UserRole = 'admin' | 'user';

export type AccountStatus = 'active' | 'inactive';

/** Payload del access token. Lo firma la API y lo lee el middleware de auth. */
export interface JWTPayload {
  sub: string;
  email: string;
  roles: UserRole[];
  /** Sólo presente en el refresh token. */
  type?: 'refresh';
  /**
   * `User.tokenVersion` al emitir el token. Si la cuenta la subió después
   * (recuperó la contraseña), el token ya no vale. Ausente en los tokens
   * emitidos antes de que existiera: cuenta como 0.
   */
  tv?: number;
  iat?: number;
  exp?: number;
}

/** Sobre uniforme de la API. El errorHandler garantiza esta forma también en los errores. */
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
  details?: unknown;
  code?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  picture?: string;
  role: UserRole;
  email_verified: boolean;
  account_status: AccountStatus;
  /** Falta aceptar los Términos vigentes. Lo resuelve la API, la UI no lo deriva. */
  terms_pending: boolean;
  /** Tiene contraseña. Sin ella entra sólo con Google. */
  has_password: boolean;
  /** Tiene una cuenta de Google conectada. */
  google_linked: boolean;
  /** El correo de la cuenta de Google conectada, para mostrarlo. */
  google_email?: string;
  /** Puede conectar Google: la entrega está prendida y no es admin. */
  google_available: boolean;
}

/** Detalle de `GOOGLE_SIGNUP_REQUIRED`: con qué datos de Google se crearía la cuenta. */
export interface GoogleSignupDetails {
  email: string;
  name: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
  recaptchaToken?: string;
}

export interface RegisterCredentials {
  email: string;
  password: string;
  name: string;
  acceptedTerms: true;
  recaptchaToken?: string;
}

export interface ForgotPasswordRequest {
  email: string;
  recaptchaToken?: string;
}

export interface ResetPasswordRequest {
  token: string;
  password: string;
}

export interface SetPasswordRequest {
  token: string;
  password: string;
  acceptedTerms: true;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface ChangeEmailRequest {
  newEmail: string;
  password: string;
}

/** Lo que devuelve `POST /api/auth/login` y `POST /api/auth/refresh`. */
export interface AuthResponse {
  accessToken: string;
  user: AuthUser;
}

/** Lo que devuelve `GET /api/auth/me`. */
export interface AuthUserResponse {
  user: AuthUser;
}

export * from './project.js';
export * from './activity.js';
export * from './material.js';
export * from './labor.js';
export * from './budget.js';
export * from './chat.js';
export * from './provider.js';
export * from './crew.js';
export * from './document.js';
export * from './milestone.js';
export * from './notification.js';
export * from './money.js';
export * from './payment.js';
export * from './errors.js';
export * from './calendar.js';
export * from './subscription.js';
export * from './platform.js';
export * from './campaign.js';
export * from './inventory.js';
export * from './public-config.js';
export * from './account-closure.js';
