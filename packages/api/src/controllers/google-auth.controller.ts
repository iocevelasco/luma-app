import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import {
  googleAuthRequestSchema,
  googleLinkRequestSchema,
  googleUnlinkRequestSchema,
} from '@luma/shared';
import { REQUIRE_EMAIL_VERIFICATION } from '../config/app.config.js';
import { User, type IUser } from '../models/User.js';
import { EmailService } from '../services/email.service.js';
import {
  isGoogleAuthoritative,
  verifyGoogleCredential,
  type GoogleIdentity,
} from '../services/google-identity.service.js';
import { isReactivable, reactivationError } from '../services/account-closure.service.js';
import { AUTH_USER_FIELDS, issueSession, toAuthUser } from '../services/session-issue.service.js';
import { forgetTokenVersion } from '../services/session.service.js';
import { createAccount } from '../services/signup.service.js';
import {
  badRequest,
  forbidden,
  googleAlreadyLinked,
  googleLinkRequired,
  googleNotAllowed,
  googleSignupRequired,
  googleUnlinkNeedsPassword,
  isDuplicateKeyError,
  notFound,
  wrongPassword,
} from '../utils/errors.js';
import { sessionOptionsFor } from '../utils/mobile-client.js';
import { randomToken } from './auth.controller.js';

/**
 * Entrar, registrarse, conectar y desconectar con Google (ADR-005 §1).
 *
 * La regla de fondo (ADR-005 §1, cuarta ronda): **Google se une solo a una
 * cuenta con ese correo únicamente si Google es autoridad sobre el correo**
 * (`@gmail.com` o Workspace del mismo dominio). Al unirse, la cuenta queda en
 * manos de quien prueba tener la casilla: se cierran todas las sesiones y se
 * borra la contraseña. Así, si alguien había registrado ese correo antes con
 * una contraseña suya, queda afuera en el acto. Para cualquier otro correo, y
 * para una cuenta que ya tiene otro Google, se conecta poniendo la contraseña.
 *
 * No se guarda ningún token de Google: sólo el `sub` (la identidad) y el
 * correo de esa cuenta, para mostrarlo.
 */

const VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

function parseOrThrow<T>(result: { success: true; data: T } | { success: false; error: { issues: unknown } }): T {
  if (!result.success) throw badRequest('Datos inválidos', result.error.issues);
  return result.data;
}

/** Antes de cualquier escritura (§1.5): quién no entra con Google, aunque la credencial valga. */
function assertCanUseGoogle(user: IUser): void {
  if (user.purgedAt || !user.enabled || user.account_status === 'inactive') {
    throw forbidden('La cuenta está deshabilitada.');
  }
  if (user.role === 'admin') throw googleNotAllowed();
}

function notifyLinkChanged(
  user: IUser,
  googleEmail: string,
  linked: boolean,
  passwordRemoved = false,
): void {
  // Un correo nunca voltea la acción que lo dispara.
  void EmailService.sendGoogleLinkChanged({
    to: user.email,
    name: user.name,
    googleEmail,
    linked,
    passwordRemoved,
  }).catch(() => undefined);
}

/**
 * Une Google a la cuenta que tiene ese correo, cuando Google es autoridad sobre
 * él. Una sola operación condicionada a que la cuenta siga sin Google.
 *
 * Quien entra prueba tener la casilla. Lo que había antes depende:
 *
 * - **Contraseña probada** (`passwordProvenAt`: la eligió quien tiene la
 *   casilla, ver `User`): se conserva, junto con las sesiones. Es la misma
 *   persona; así puede tener contraseña y Google a la vez.
 * - **Contraseña sin probar, o ninguna**: pudo elegirla otra persona
 *   (registrar un correo ajeno no exige confirmarlo para entrar), igual que un
 *   enlace de activación que pasó por otras manos. Se borran la contraseña y
 *   todo token pendiente, y se sube `tokenVersion`: cualquier sesión abierta
 *   con la contraseña vieja cae ya. Quien de verdad la tenía sigue entrando con
 *   Google, y puede crear otra (probada) con «Olvidé mi contraseña».
 *
 * Devuelve la cuenta unida y si se quitó la contraseña, o `null` si otro pedido
 * la unió en el medio.
 */
async function linkByAuthoritativeEmail(
  user: IUser,
  identity: GoogleIdentity,
): Promise<{ user: IUser; passwordRemoved: boolean } | null> {
  const keepsPassword = Boolean(user.password && user.passwordProvenAt);
  const link = { googleSub: identity.sub, googleEmail: identity.email, email_verified: true };

  let linked: IUser | null;
  try {
    linked = await User.findOneAndUpdate(
      { _id: user._id, googleSub: { $exists: false } },
      keepsPassword
        ? { $set: link, $unset: { activationLinkHeldBy: '', claimedViaLinkBy: '' } }
        : {
            $set: link,
            $unset: {
              password: '',
              passwordProvenAt: '',
              resetToken: '',
              resetTokenExpires: '',
              emailVerificationToken: '',
              emailVerificationTokenExpires: '',
              pendingEmail: '',
              emailChangeToken: '',
              emailChangeTokenExpires: '',
              activationLinkHeldBy: '',
              claimedViaLinkBy: '',
            },
            $inc: { tokenVersion: 1 },
          },
      { new: true },
    ).select(AUTH_USER_FIELDS);
  } catch (error) {
    // Ese `sub` se unió a otra cuenta en el medio: lo frena el índice único.
    if (isDuplicateKeyError(error)) throw googleAlreadyLinked();
    throw error;
  }
  if (!linked) return null;
  if (!keepsPassword) forgetTokenVersion(String(linked._id));
  return { user: linked, passwordRemoved: !keepsPassword && Boolean(user.password) };
}

/**
 * Activa con Google la cuenta invitada de un enlace de `/activate` (ADR-005
 * §1.9 bis). El token prueba que la persona tiene la casilla invitada, y la
 * credencial, que tiene ese Google: se unen aunque los correos no coincidan
 * (invitada como `ana@estudio.com`, entra con `ana.perez@gmail.com`).
 *
 * - Si el enlace pasó por manos de quien invitó (el mail no salió), el token
 *   no prueba nada y no sirve para Google: quien invitó lo uniría a su propio
 *   Google. Ahí se elige una contraseña (que deja la cuenta atada a ese enlace
 *   hasta recuperarla por mail) o se entra con el Google del correo invitado.
 * - Si ese Google ya es de otra cuenta, no se entra a esa en silencio: la
 *   invitada quedaría pendiente y sus obras, en otro lado.
 * - Una cuenta con contraseña que recibe un enlace de activación nuevo es una
 *   atada a un enlace en mano (`claimedViaLinkBy`): esa contraseña no la eligió
 *   su dueño. Se borra y se cierran sus sesiones.
 *
 * Una sola escritura, condicionada a que el token siga vigente, sin Google y
 * sin enlace en mano.
 */
async function activateWithLink(
  req: Request,
  res: Response,
  token: string,
  identity: GoogleIdentity,
) {
  const user = await User.findOne({
    emailVerificationToken: token,
    emailVerificationTokenExpires: { $gt: new Date() },
  }).select(`${AUTH_USER_FIELDS} +emailVerificationToken`);
  if (!user || user.googleSub) throw badRequest('El enlace es inválido o venció.');
  assertCanUseGoogle(user);
  if (user.activationLinkHeldBy) {
    throw badRequest(
      'Este enlace no sirve para entrar con Google. Elige una contraseña, o entra con la cuenta de Google del correo al que te invitaron.',
    );
  }

  const owner = await User.exists({ googleSub: identity.sub });
  if (owner) throw googleAlreadyLinked();

  const hadPassword = Boolean(user.password);
  let activated: IUser | null;
  try {
    activated = await User.findOneAndUpdate(
      {
        _id: user._id,
        emailVerificationToken: token,
        googleSub: { $exists: false },
        activationLinkHeldBy: { $exists: false },
      },
      {
        $set: { googleSub: identity.sub, googleEmail: identity.email, email_verified: true },
        $unset: {
          emailVerificationToken: '',
          emailVerificationTokenExpires: '',
          claimedViaLinkBy: '',
          ...(hadPassword && { password: '', passwordProvenAt: '', resetToken: '', resetTokenExpires: '' }),
        },
        ...(hadPassword && { $inc: { tokenVersion: 1 } }),
      },
      { new: true },
    ).select(AUTH_USER_FIELDS);
  } catch (error) {
    if (isDuplicateKeyError(error)) throw googleAlreadyLinked();
    throw error;
  }
  if (!activated) throw badRequest('El enlace es inválido o venció.');
  if (hadPassword) forgetTokenVersion(String(activated._id));

  notifyLinkChanged(activated, identity.email, true, hadPassword);
  return res.json({ success: true, data: issueSession(res, activated, sessionOptionsFor(req)) });
}

/**
 * `POST /api/auth/google` — `{ credential, acceptedTerms?, activationToken? }`.
 *
 * El mismo pedido desde `/login` y desde `/register`: la API no necesita saber
 * de qué pantalla viene. Responde como `login`.
 */
export async function googleAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const { credential, acceptedTerms, activationToken } = parseOrThrow(
      googleAuthRequestSchema.safeParse(req.body),
    );
    const identity = await verifyGoogleCredential(credential);

    // Desde `/activate`: activa la invitada del enlace, no la del correo de Google.
    if (activationToken) {
      return await activateWithLink(req, res, activationToken, identity);
    }

    // 1. Ya conectada: la identidad es el `sub`, el correo puede haber cambiado.
    const linked = await User.findOne({ googleSub: identity.sub }).select(AUTH_USER_FIELDS);
    if (linked) {
      if (isReactivable(linked)) throw await reactivationError(linked);
      assertCanUseGoogle(linked);
      return res.json({ success: true, data: issueSession(res, linked, sessionOptionsFor(req)) });
    }

    // Sólo contra `email`, nunca contra `pendingEmail`.
    const existing = await User.findOne({ email: identity.email }).select(AUTH_USER_FIELDS);

    // 2. No hay cuenta: se crea, pero sólo con los Términos aceptados.
    if (!existing) {
      if (acceptedTerms !== true) {
        throw googleSignupRequired({ email: identity.email, name: identity.name });
      }
      return await signUpWithGoogle(req, res, identity);
    }

    assertCanUseGoogle(existing);

    // 3. Google es autoridad sobre el correo y la cuenta no tiene otro Google:
    // se une sola. Sirve para la invitada que nunca activó y para quien ya
    // tenía contraseña; en los dos casos la cuenta queda sólo con Google.
    if (!existing.googleSub && isGoogleAuthoritative(identity)) {
      const result = await linkByAuthoritativeEmail(existing, identity);
      if (result) {
        notifyLinkChanged(result.user, identity.email, true, result.passwordRemoved);
        return res.json({ success: true, data: issueSession(res, result.user, sessionOptionsFor(req)) });
      }
      // Otro pedido la unió en el medio: un `googleSub` nunca se pisa.
      throw googleLinkRequired('otherGoogle');
    }

    // La cuenta ya tiene otra cuenta de Google conectada: no se pisa, y poner la
    // contraseña tampoco la cambiaría (`linkGoogle` lo rechaza). Se entra con esa.
    if (existing.googleSub) {
      throw googleLinkRequired('otherGoogle');
    }

    // 4. Invitada sin activar, pero Google no es autoridad sobre ese correo: la
    // activa el enlace que llegó a la casilla, no Google.
    if (!existing.password && !existing.googleSub) {
      throw googleLinkRequired('invited');
    }

    // 5. Tiene contraseña y Google no es autoridad sobre el correo: se conecta
    // con la contraseña.
    throw googleLinkRequired();
  } catch (error) {
    return next(error);
  }
}

async function signUpWithGoogle(req: Request, res: Response, identity: GoogleIdentity) {
  // Nace verificada sólo si Google es autoridad sobre el correo. Si no, es un
  // registro como cualquier otro: le llega el correo de verificación.
  const verified = isGoogleAuthoritative(identity) || !REQUIRE_EMAIL_VERIFICATION;
  const verificationToken = randomToken();

  let user: IUser;
  try {
    user = await createAccount(
      {
        email: identity.email,
        name: identity.name,
        emailVerified: verified,
        ...(!verified && {
          verification: {
            token: verificationToken,
            expires: new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS),
          },
        }),
        google: { sub: identity.sub, email: identity.email },
      },
      req,
    );
  } catch (error) {
    // Dos clics seguidos, o el correo se registró entre la lectura y el alta:
    // el índice único lo frena y la persona vuelve a intentar.
    if (isDuplicateKeyError(error)) throw googleLinkRequired();
    throw error;
  }

  if (!verified) {
    void EmailService.sendEmailVerificationEmail(user.email, verificationToken, user.name).catch(
      () => undefined,
    );
  }

  const created = (await User.findById(user._id).select(AUTH_USER_FIELDS)) ?? user;
  return res.status(201).json({ success: true, data: issueSession(res, created, sessionOptionsFor(req)) });
}

/**
 * `POST /api/auth/google/link` — `{ credential, password }`, con sesión.
 *
 * La prueba es la contraseña actual, no el correo: sirve también para quien
 * usa otro correo en Google. La contraseña incorrecta es un 403, nunca un 401.
 */
export async function linkGoogle(req: Request, res: Response, next: NextFunction) {
  try {
    const { credential, password } = parseOrThrow(googleLinkRequestSchema.safeParse(req.body));

    const user = await User.findById(req.user?.sub).select(AUTH_USER_FIELDS);
    if (!user) throw notFound('No encontramos tu cuenta.');
    assertCanUseGoogle(user);
    if (!user.password || !(await bcrypt.compare(password, user.password))) {
      throw wrongPassword('La contraseña no es correcta.');
    }

    const identity = await verifyGoogleCredential(credential);

    if (user.googleSub === identity.sub) {
      return res.json({ success: true, data: { user: toAuthUser(user) } });
    }
    if (user.googleSub) {
      throw googleAlreadyLinked('Tu cuenta ya tiene otra cuenta de Google conectada. Desconéctala primero.');
    }

    try {
      const { matchedCount } = await User.updateOne(
        { _id: user._id, googleSub: { $exists: false } },
        { $set: { googleSub: identity.sub, googleEmail: identity.email } },
      );
      if (matchedCount === 0) throw googleAlreadyLinked();
    } catch (error) {
      if (isDuplicateKeyError(error)) throw googleAlreadyLinked();
      throw error;
    }

    user.googleSub = identity.sub;
    user.googleEmail = identity.email;
    notifyLinkChanged(user, identity.email, true);
    return res.json({ success: true, data: { user: toAuthUser(user) } });
  } catch (error) {
    return next(error);
  }
}

/**
 * `DELETE /api/auth/google/link` — `{ password }`, con sesión. Una cuenta sin
 * contraseña no puede: se quedaría sin forma de entrar.
 */
export async function unlinkGoogle(req: Request, res: Response, next: NextFunction) {
  try {
    const { password } = parseOrThrow(googleUnlinkRequestSchema.safeParse(req.body));

    const user = await User.findById(req.user?.sub).select(AUTH_USER_FIELDS);
    if (!user) throw notFound('No encontramos tu cuenta.');
    if (!user.googleSub) {
      return res.json({ success: true, data: { user: toAuthUser(user) } });
    }
    if (!user.password) throw googleUnlinkNeedsPassword();
    if (!(await bcrypt.compare(password, user.password))) {
      throw wrongPassword('La contraseña no es correcta.');
    }

    const googleEmail = user.googleEmail ?? '';
    await User.updateOne({ _id: user._id }, { $unset: { googleSub: '', googleEmail: '' } });

    user.googleSub = undefined;
    user.googleEmail = undefined;
    if (googleEmail) notifyLinkChanged(user, googleEmail, false);
    return res.json({ success: true, data: { user: toAuthUser(user) } });
  } catch (error) {
    return next(error);
  }
}
