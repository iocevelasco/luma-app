import {
  TRIAL_REMINDER_KEYS,
  extendTrial,
  type TrialExtensionRefusal,
} from '@luma/shared';
import { Notification } from '../models/Notification.js';
import { Subscription } from '../models/Subscription.js';
import { User } from '../models/User.js';
import { EmailService } from './email.service.js';
import { loadFacts } from './subscription.service.js';

/**
 * Regalarle días de prueba a una cuenta (`trial:extend`). La regla —cuántos
 * días, a quién no, desde cuándo se cuentan— vive en `extendTrial` de
 * `@luma/shared/billing`; acá se leen los hechos, se guarda la fecha nueva y
 * se le avisa a la persona por correo y en la campana.
 *
 * Lo único que tiene que salir sí o sí es la fecha nueva: el correo y el aviso
 * se intentan después y, si fallan, se informan sin deshacer la extensión
 * (misma regla que el resto de los avisos).
 */

export type TrialExtensionFailure =
  | TrialExtensionRefusal
  | 'user_not_found'
  | 'inactive_account'
  | 'no_subscription'
  | 'several_subscriptions';

export interface TrialExtensionPlan {
  userId: string;
  email: string;
  name: string;
  organizationId: string;
  days: number;
  previousEnd: Date;
  trialEndsAt: Date;
  wasExpired: boolean;
}

export type TrialExtensionPreview =
  | { ok: true; plan: TrialExtensionPlan }
  | { ok: false; reason: TrialExtensionFailure };

export interface TrialExtensionResult {
  plan: TrialExtensionPlan;
  emailSent: boolean;
  notified: boolean;
}

/** Qué pasaría, sin tocar nada. */
export async function previewTrialExtension(
  email: string,
  days: number,
  now: Date = new Date(),
): Promise<TrialExtensionPreview> {
  const user = await User.findOne({ email: email.trim().toLowerCase() }).select(
    '_id email name account_status enabled',
  );
  if (!user) return { ok: false, reason: 'user_not_found' };
  if (user.account_status === 'inactive' || user.enabled === false) {
    return { ok: false, reason: 'inactive_account' };
  }

  // La prueba es de la Empresa que paga, y la paga su dueño.
  const subscriptions = await Subscription.find({ owner: user._id }).select('organization');
  if (subscriptions.length === 0) return { ok: false, reason: 'no_subscription' };
  if (subscriptions.length > 1) return { ok: false, reason: 'several_subscriptions' };
  const organizationId = String(subscriptions[0].organization);

  const result = extendTrial(await loadFacts(organizationId), days, now);
  if (!result.ok) return { ok: false, reason: result.reason };

  return {
    ok: true,
    plan: {
      userId: String(user._id),
      email: user.email,
      name: user.name,
      organizationId,
      days,
      previousEnd: result.previousEnd,
      trialEndsAt: result.trialEndsAt,
      wasExpired: result.wasExpired,
    },
  };
}

/** Correo por defecto de la extensión; una campaña masiva pasa el suyo (con novedades). */
const defaultExtensionEmail = (plan: TrialExtensionPlan): Promise<boolean> =>
  EmailService.sendTrialExtended(plan.email, plan.name, plan.days, plan.trialEndsAt, plan.wasExpired);

/** Guarda la fecha nueva y avisa por correo y en la campana. */
export async function applyTrialExtension(
  plan: TrialExtensionPlan,
  sendEmail: (plan: TrialExtensionPlan) => Promise<boolean> = defaultExtensionEmail,
): Promise<TrialExtensionResult> {
  await Subscription.updateOne(
    { organization: plan.organizationId },
    {
      $set: { trialEndsAt: plan.trialEndsAt, trialEndedEarlyAt: null },
      // Los avisos de fin de prueba vuelven a salir antes de la fecha nueva.
      $pull: { remindersSent: { $in: [...TRIAL_REMINDER_KEYS] } },
    },
  );

  let notified = false;
  try {
    await Notification.create({
      user: plan.userId,
      type: 'trial_extended',
      subjectName: String(plan.days),
      link: '/admin/settings/subscription',
    });
    notified = true;
  } catch (error) {
    console.error('❌ [TRIAL] aviso de extensión:', error);
  }

  let emailSent = false;
  try {
    emailSent = await sendEmail(plan);
  } catch (error) {
    console.error('❌ [TRIAL] correo de extensión:', error);
  }

  return { plan, emailSent, notified };
}
