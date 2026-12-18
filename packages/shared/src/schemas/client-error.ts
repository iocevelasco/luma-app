import { z } from 'zod';

/** Topes del reporte: alcanzan para leer el error y no para mandar una página entera. */
export const CLIENT_ERROR_MESSAGE_MAX_LENGTH = 500;
export const CLIENT_ERROR_STACK_MAX_LENGTH = 4000;
export const CLIENT_ERROR_PATH_MAX_LENGTH = 300;
export const CLIENT_ERROR_USER_AGENT_MAX_LENGTH = 400;

export const CLIENT_ERROR_KINDS = ['error', 'unhandledrejection', 'boundary'] as const;
export type ClientErrorKind = (typeof CLIENT_ERROR_KINDS)[number];

/** Corta en vez de rechazar: un stack largo sigue sirviendo por su principio. */
const clipped = (max: number) => z.string().transform((value) => value.slice(0, max));

/**
 * Un error de la SPA, tal como lo reporta el navegador a
 * `POST /api/public/client-errors`. Sin datos de la persona: ni id, ni correo.
 * `path` va sin query ni hash (los enlaces de activación llevan el token ahí),
 * y el schema lo vuelve a cortar por si el cliente no lo hizo.
 */
export const clientErrorReportSchema = z.object({
  kind: z.enum(CLIENT_ERROR_KINDS),
  message: clipped(CLIENT_ERROR_MESSAGE_MAX_LENGTH),
  stack: clipped(CLIENT_ERROR_STACK_MAX_LENGTH).optional(),
  path: clipped(CLIENT_ERROR_PATH_MAX_LENGTH).transform((value) => value.split(/[?#]/)[0]),
  version: z.string().max(40),
  buildTime: z.string().max(40).optional(),
  userAgent: clipped(CLIENT_ERROR_USER_AGENT_MAX_LENGTH),
});

export type ClientErrorReport = z.infer<typeof clientErrorReportSchema>;
export type ClientErrorReportInput = z.input<typeof clientErrorReportSchema>;
