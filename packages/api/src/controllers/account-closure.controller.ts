import { accountClosureSchema, reactivateAccountSchema } from '@luma/shared';
import type { Request, Response } from 'express';
import {
  acceptRetention,
  closeAccount,
  closurePreview,
  reactivateAccount,
} from '../services/account-closure.service.js';
import { clearRefreshTokenCookie, issueSession } from '../services/session-issue.service.js';
import { forgetTokenVersion } from '../services/session.service.js';
import { badRequest, unauthenticated } from '../utils/errors.js';
import { isMobileClient } from '../utils/mobile-client.js';

function userId(req: Request): string {
  const id = req.user?.sub;
  if (!id) throw unauthenticated();
  return id;
}

/** `GET /api/account/closure`: qué pasa si se da de baja y si hay oferta. */
export async function getClosurePreview(req: Request, res: Response) {
  res.json({ success: true, data: await closurePreview(userId(req)) });
}

/** `POST /api/account/closure/retention`: se queda con el descuento. */
export async function acceptClosureRetention(req: Request, res: Response) {
  res.json({ success: true, data: await acceptRetention(userId(req)) });
}

/** `POST /api/account/closure`: da de baja la cuenta y cierra la sesión. */
export async function closeOwnAccount(req: Request, res: Response) {
  const parsed = accountClosureSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Datos inválidos', parsed.error.issues);
  const id = userId(req);
  await closeAccount(id, parsed.data);
  forgetTokenVersion(id);
  clearRefreshTokenCookie(res);
  res.json({ success: true, data: { closed: true } });
}

/** `POST /api/auth/reactivate`: público, con el token del error `ACCOUNT_DEACTIVATED`. */
export async function reactivateOwnAccount(req: Request, res: Response) {
  const parsed = reactivateAccountSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Datos inválidos', parsed.error.issues);
  const user = await reactivateAccount(parsed.data.token);
  res.json({
    success: true,
    data: issueSession(res, user, isMobileClient(req) ? { exposeRefreshToken: true } : undefined),
  });
}
