import type { Request, Response } from 'express';
import { clientErrorReportSchema } from '@luma/shared';
import { badRequest } from '../utils/errors.js';

/**
 * `POST /api/public/client-errors` — un error que la SPA vio en el navegador.
 *
 * No se guarda: sale como una línea JSON en stdout (`type: "client_error"`) y se
 * lee en los logs de Coolify. Sin sesión, porque un crash puede pasar antes del
 * login (una WebView, un Safari viejo). Sin IP ni id de persona: lo que importa
 * es el navegador y la versión, no quién.
 */
export function reportClientError(req: Request, res: Response) {
  const parsed = clientErrorReportSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('El reporte de error no tiene el formato esperado.');

  console.warn(JSON.stringify({ type: 'client_error', at: new Date().toISOString(), ...parsed.data }));
  res.status(204).end();
}
