import { z } from 'zod';

/**
 * Schemas zod compartidos. La API los usa para validar el body (el errorHandler
 * traduce un ZodError a 400 con `details`), y el frontend los usa como resolver
 * de React Hook Form. Una sola definición, dos usos.
 */

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'El email es obligatorio')
  .email('Email inválido');

export const passwordSchema = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .max(128, 'La contraseña es demasiado larga');

export const nameSchema = z
  .string()
  .trim()
  .min(2, 'El nombre debe tener al menos 2 caracteres')
  .max(80, 'El nombre es demasiado largo');

export const userRoleSchema = z.enum(['admin', 'user']);

export const loginCredentialsSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'La contraseña es obligatoria'),
  recaptchaToken: z.string().optional(),
});

/** Quien crea la cuenta tiene que aceptar los Términos: sin esto no hay alta. */
export const acceptedTermsSchema = z.literal(true, {
  errorMap: () => ({ message: 'Tenés que aceptar los Términos y la Política de Privacidad' }),
});

export const registerCredentialsSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  name: nameSchema,
  acceptedTerms: acceptedTermsSchema,
  recaptchaToken: z.string().optional(),
});

export const forgotPasswordRequestSchema = z.object({
  email: emailSchema,
  recaptchaToken: z.string().optional(),
});

export const resetPasswordRequestSchema = z.object({
  token: z.string().min(1, 'Token inválido'),
  password: passwordSchema,
});

/** Activar una cuenta invitada también es un alta: acepta los Términos acá. */
export const setPasswordRequestSchema = resetPasswordRequestSchema.extend({
  acceptedTerms: acceptedTermsSchema,
});

export const acceptTermsRequestSchema = z.object({
  acceptedTerms: acceptedTermsSchema,
});

/**
 * La credencial es el ID token que entrega el botón de Google. Es largo (un
 * JWT firmado), pero no infinito: el tope corta un body absurdo antes de
 * verificar nada.
 */
const googleCredentialSchema = z.string().min(1, 'Falta la credencial de Google').max(4096);

/**
 * Entrar o registrarse con Google: el mismo pedido desde `/login` y desde
 * `/register`. Sin `acceptedTerms` no se crea ninguna cuenta.
 */
export const googleAuthRequestSchema = z.object({
  credential: googleCredentialSchema,
  acceptedTerms: acceptedTermsSchema.optional(),
  /**
   * Desde `/activate`: el token del enlace de invitación. Activa **esa** cuenta
   * invitada con este Google aunque los correos no coincidan, igual que elegir
   * una contraseña con el enlace.
   */
  activationToken: z.string().trim().min(1).max(200).optional(),
});

/** Conectar Google a la cuenta: la prueba es la contraseña actual. */
export const googleLinkRequestSchema = z.object({
  credential: googleCredentialSchema,
  password: z.string().min(1, 'La contraseña es obligatoria'),
});

/** Desconectar Google: también con la contraseña. */
export const googleUnlinkRequestSchema = z.object({
  password: z.string().min(1, 'La contraseña es obligatoria'),
});

export type GoogleAuthRequestInput = z.infer<typeof googleAuthRequestSchema>;
export type GoogleLinkRequestInput = z.infer<typeof googleLinkRequestSchema>;
export type GoogleUnlinkRequestInput = z.infer<typeof googleUnlinkRequestSchema>;

/** Generar el feed de calendario: en qué idioma van los textos fijos. */
export const createCalendarFeedSchema = z.object({
  language: z.enum(['es-ES', 'es-AR', 'pt']).default('es-ES'),
});

export const resendVerificationSchema = z.object({
  email: emailSchema,
});

export const changePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1, 'La contraseña actual es obligatoria'),
  newPassword: passwordSchema,
});

export const changeEmailRequestSchema = z.object({
  newEmail: emailSchema,
  password: z.string().min(1, 'La contraseña es obligatoria'),
});

export type LoginCredentialsInput = z.infer<typeof loginCredentialsSchema>;
export type RegisterCredentialsInput = z.infer<typeof registerCredentialsSchema>;
export type ForgotPasswordRequestInput = z.infer<typeof forgotPasswordRequestSchema>;
export type ResetPasswordRequestInput = z.infer<typeof resetPasswordRequestSchema>;
export type ChangePasswordRequestInput = z.infer<typeof changePasswordRequestSchema>;
export type ChangeEmailRequestInput = z.infer<typeof changeEmailRequestSchema>;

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
export * from './payment.js';
export * from './subscription.js';
export * from './platform.js';
export * from './campaign.js';
export * from './feedback.js';
export * from './inventory.js';
export * from './client-error.js';
export * from './account-closure.js';
