import crypto from 'node:crypto';
import type { Request } from 'express';

/**
 * La app nativa no puede correr reCAPTCHA v3 ni leer la cookie httpOnly.
 * Se identifica con `X-Luma-Client-Key`. Sin la variable, o si no coincide,
 * el pedido se trata como de la web.
 *
 * Se lee en cada pedido (no se congela en `app.config`) para que los tests
 * puedan prenderla y apagarla.
 */
export function isMobileClient(req: Request): boolean {
  const expected = process.env.MOBILE_CLIENT_KEY;
  const provided = req.get('x-luma-client-key');
  if (!expected || !provided) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Opciones de `issueSession`: la app recibe el refresh en el cuerpo para plantarlo en su WebView. */
export function sessionOptionsFor(req: Request): { exposeRefreshToken: true } | undefined {
  return isMobileClient(req) ? { exposeRefreshToken: true } : undefined;
}
