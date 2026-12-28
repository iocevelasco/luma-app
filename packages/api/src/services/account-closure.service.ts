/**
 * Baja de cuenta autoservicio.
 *
 * - Antes de la baja, al dueño que paga en Bs/USDT se le ofrece una vez el 20%
 *   por 3 meses (`retentionOfferEligible`, `@luma/shared/billing`). Aceptarla
 *   es un hecho en `Subscription.retentionAcceptedAt` y no da de baja nada.
 * - La baja es la lógica de siempre (`inactive` + `enabled: false`), con
 *   `deactivated_by` = la misma persona: eso la vuelve reactivable desde el
 *   login hasta la purga (`ACCOUNT_PURGE_RETENTION_DAYS`).
 * - Sus obras van a la papelera con `deletedAt` = `deactivated_at`: así el
 *   reactivar sabe cuáles restaurar sin guardar otra lista.
 * - Se cancela el cobro con tarjeta de sus Empresas y se cierran sus sesiones.
 */
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  ACCOUNT_PURGE_RETENTION_DAYS,
  RETENTION_PROMO,
  retentionOfferEligible,
  type AccountClosureInput,
  type AccountClosurePreview,
  type RetentionAccepted,
} from '@luma/shared';
import { OrganizationMember } from '../models/OrganizationMember.js';
import { Project } from '../models/Project.js';
import { Subscription } from '../models/Subscription.js';
import { User, type IUser } from '../models/User.js';
import { accountDeactivated, conflict, forbidden, notFound, wrongPassword } from '../utils/errors.js';
import { EmailService } from './email.service.js';
import { verifyGoogleCredential } from './google-identity.service.js';
import { moveToTrash, restoreFromTrash } from './project-deletion.service.js';
import { cancelStripeBilling } from './stripe.service.js';
import { loadFacts } from './subscription.service.js';

const DAY_MS = 86_400_000;
const REACTIVATION_TTL_MS = 15 * 60 * 1000;

const hash = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

/** La Empresa de la que es dueña (a lo sumo una en la práctica). */
async function ownedOrganization(userId: string) {
  const membership = await OrganizationMember.findOne({ user: userId, role: 'owner' }).select('organization');
  return membership?.organization ?? null;
}

async function offerFor(userId: string, now: Date): Promise<boolean> {
  const org = await ownedOrganization(userId);
  if (!org) return false;
  return retentionOfferEligible(await loadFacts(org), now);
}

export async function closurePreview(userId: string, now = new Date()): Promise<AccountClosurePreview> {
  const user = await User.findById(userId).select('+password +googleSub');
  if (!user) throw notFound('No encontramos tu cuenta.');
  const [eligible, ownedProjects] = await Promise.all([
    user.role === 'admin' ? Promise.resolve(false) : offerFor(userId, now),
    Project.countDocuments({ createdBy: userId }),
  ]);
  return {
    retentionOffer: eligible ? { percentOff: RETENTION_PROMO.percentOff, months: RETENTION_PROMO.months } : null,
    ownedProjects,
    hasPassword: Boolean(user.password),
    hasGoogle: Boolean(user.googleSub),
    retentionDays: ACCOUNT_PURGE_RETENTION_DAYS,
  };
}

export async function acceptRetention(userId: string, now = new Date()): Promise<RetentionAccepted> {
  const org = await ownedOrganization(userId);
  if (!org || !retentionOfferEligible(await loadFacts(org), now)) {
    throw conflict('Esta oferta ya no está disponible para tu cuenta.');
  }
  // Condición en el filtro: dos clics seguidos no la toman dos veces.
  const updated = await Subscription.findOneAndUpdate(
    { organization: org, retentionAcceptedAt: null },
    { $set: { retentionAcceptedAt: now } },
  );
  if (!updated) throw conflict('Esta oferta ya no está disponible para tu cuenta.');
  return { percentOff: RETENTION_PROMO.percentOff, months: RETENTION_PROMO.months };
}

async function assertIdentity(user: IUser, input: AccountClosureInput): Promise<void> {
  if (input.password) {
    if (!user.password || !(await bcrypt.compare(input.password, user.password))) {
      throw wrongPassword('La contraseña no es correcta.');
    }
    return;
  }
  const identity = await verifyGoogleCredential(input.googleCredential as string);
  if (!user.googleSub || identity.sub !== user.googleSub) {
    throw wrongPassword('Esa cuenta de Google no es la conectada a tu cuenta.');
  }
}

export async function closeAccount(userId: string, input: AccountClosureInput, now = new Date()): Promise<void> {
  const user = await User.findById(userId).select('+password +googleSub');
  if (!user || user.account_status === 'inactive') throw notFound('No encontramos tu cuenta.');
  if (user.role === 'admin') throw forbidden('Las cuentas de administración no se dan de baja desde aquí.');
  await assertIdentity(user, input);

  // Primero lo que puede fallar afuera: si Stripe no responde, no se da de baja
  // a medias con el cobro vivo.
  const org = await ownedOrganization(userId);
  if (org) {
    const subscription = await Subscription.findOne({ organization: org });
    if (subscription) await cancelStripeBilling(subscription);
  }

  const projects = await Project.find({ createdBy: userId });
  for (const project of projects) await moveToTrash(project, userId, now);

  await User.updateOne(
    { _id: userId },
    {
      $set: {
        account_status: 'inactive',
        enabled: false,
        deactivated_at: now,
        deactivated_by: user._id,
        closureReason: input.reason ?? 'other',
        ...(input.note ? { closureNote: input.note } : {}),
      },
      $inc: { tokenVersion: 1 },
      $unset: { calendarFeedTokenHash: '', calendarFeedCreatedAt: '' },
    },
  );

  const purgeAt = new Date(now.getTime() + ACCOUNT_PURGE_RETENTION_DAYS * DAY_MS);
  void EmailService.sendAccountClosed(user.email, user.name, purgeAt);
}

/** ¿Es una baja propia que todavía se puede revertir? */
export function isReactivable(user: IUser, now = new Date()): boolean {
  if (user.purgedAt || user.account_status !== 'inactive' || !user.deactivated_at) return false;
  if (!user.deactivated_by || String(user.deactivated_by) !== String(user._id)) return false;
  return now.getTime() < user.deactivated_at.getTime() + ACCOUNT_PURGE_RETENTION_DAYS * DAY_MS;
}

/** Lo que lanza el login cuando quien entra se dio de baja: un token de un solo uso. */
export async function reactivationError(user: IUser, now = new Date()) {
  const token = crypto.randomBytes(32).toString('hex');
  await User.updateOne(
    { _id: user._id },
    { $set: { reactivationTokenHash: hash(token), reactivationTokenExpiresAt: new Date(now.getTime() + REACTIVATION_TTL_MS) } },
  );
  const purgeAt = new Date((user.deactivated_at as Date).getTime() + ACCOUNT_PURGE_RETENTION_DAYS * DAY_MS);
  return accountDeactivated({ reactivationToken: token, purgeAt: purgeAt.toISOString() });
}

/** Reactiva la cuenta y restaura las obras que se fueron con la baja. */
export async function reactivateAccount(token: string, now = new Date()): Promise<IUser> {
  const user = await User.findOne({
    reactivationTokenHash: hash(token),
    reactivationTokenExpiresAt: { $gt: now },
  }).select('+reactivationTokenHash');
  if (!user || !isReactivable(user, now)) {
    throw forbidden('El enlace para reactivar venció. Vuelve a iniciar sesión.');
  }

  const deactivatedAt = user.deactivated_at as Date;
  const projects = await Project.find({
    createdBy: user._id,
    deletedBy: user._id,
    deletedAt: deactivatedAt,
    purgeAt: { $gt: now },
  });
  for (const project of projects) await restoreFromTrash(project, now);

  await User.updateOne(
    { _id: user._id },
    {
      $set: { account_status: 'active', enabled: true },
      $unset: {
        deactivated_at: '',
        deactivated_by: '',
        closureReason: '',
        closureNote: '',
        reactivationTokenHash: '',
        reactivationTokenExpiresAt: '',
      },
    },
  );
  const fresh = await User.findById(user._id).select('+password +googleSub');
  if (!fresh) throw notFound('No encontramos tu cuenta.');
  return fresh;
}
