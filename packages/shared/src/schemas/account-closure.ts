import { z } from 'zod';
import { ACCOUNT_CLOSURE_REASONS } from '../types/account-closure.js';

/** Confirmar la baja: quién es (contraseña o Google), el motivo y el sí. */
export const accountClosureSchema = z
  .object({
    password: z.string().min(1).max(200).optional(),
    googleCredential: z.string().min(1).max(4096).optional(),
    reason: z.enum(ACCOUNT_CLOSURE_REASONS).optional(),
    note: z.string().trim().max(1000).optional(),
    confirmed: z.literal(true),
  })
  .refine((v) => Boolean(v.password) !== Boolean(v.googleCredential), {
    message: 'Confirma con tu contraseña o con Google',
    path: ['password'],
  });
export type AccountClosureInput = z.infer<typeof accountClosureSchema>;

export const reactivateAccountSchema = z.object({ token: z.string().min(1).max(2048) });
