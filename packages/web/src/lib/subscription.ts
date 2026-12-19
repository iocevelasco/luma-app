import type { PlanConfig, SubscriptionOverview } from '@luma/shared';

/**
 * Qué decirle a la persona sobre su suscripción, en una función pura: la
 * usan el aviso del panel y la pantalla de Suscripción, y se prueba sola.
 *
 * Las reglas (cuándo vence, cuánto se cobra) NO viven acá: vienen resueltas
 * del servidor. Esto sólo decide qué mostrar con lo que ya llegó.
 */

export type NoticeTone = 'info' | 'warning' | 'danger';

export interface SubscriptionNotice {
  tone: NoticeTone;
  /** Clave bajo `subscription.notice`. */
  key: 'trialEnding' | 'inReview' | 'paymentFailed' | 'expired' | 'promo';
  count?: number;
  /** `YYYY-MM-DD`: el último día de la promoción. */
  lastDay?: string;
}

/** Desde cuántos días antes del fin de la prueba se avisa en todas las pantallas. */
export const TRIAL_WARNING_DAYS = 7;

/**
 * El aviso del panel, o `null` si no hay nada que decir. Callado a propósito
 * cuando todo está bien: un aviso que está siempre deja de leerse, y el día
 * que importa ya nadie lo ve.
 */
export function subscriptionNotice(
  subscription: SubscriptionOverview | undefined,
): SubscriptionNotice | null {
  if (!subscription) return null;
  return statusNotice(subscription) ?? promoNotice(subscription);
}

function statusNotice(subscription: SubscriptionOverview): SubscriptionNotice | null {
  switch (subscription.status) {
    case 'prueba':
      return subscription.trialDaysLeft !== null &&
        subscription.trialDaysLeft <= TRIAL_WARNING_DAYS
        ? { tone: 'warning', key: 'trialEnding', count: subscription.trialDaysLeft }
        : null;
    case 'en_revision':
      return { tone: 'info', key: 'inReview' };
    case 'pago_fallido':
      return { tone: 'warning', key: 'paymentFailed' };
    case 'vencida':
      return { tone: 'danger', key: 'expired' };
    default:
      return null;
  }
}

/**
 * La promoción, cuando no hay nada más urgente que decir. Tiene fecha de fin,
 * así que no queda para siempre; y quien ya la tomó no la vuelve a ver.
 */
function promoNotice(subscription: SubscriptionOverview): SubscriptionNotice | null {
  const { promo } = subscription;
  if (!promo || promo.enrolled) return null;
  if (subscription.status !== 'prueba' && subscription.status !== 'activa') return null;
  return { tone: 'info', key: 'promo', count: promo.percentOff, lastDay: promo.lastDay };
}

/**
 * Qué pasa si toca "Nueva obra" ahora.
 *
 * - `expired`: no puede crear nada; hay que renovar.
 * - `trialLimit`: en la prueba con 3 activas; la cuarta pide activar el plan.
 * - `extra`: con plan, la próxima es extra y suma lo de su escalón.
 * - `free`: entra en lo incluido.
 */
export type NextProjectState = 'free' | 'extra' | 'trialLimit' | 'expired';

export function nextProjectState(subscription: SubscriptionOverview | undefined): NextProjectState {
  if (!subscription) return 'free';
  if (subscription.status === 'ilimitado' || subscription.plan === 'unlimited') return 'free';
  if (!subscription.canWrite) return 'expired';
  const atLimit = subscription.activeProjects >= subscription.includedProjects;
  if (!atLimit || subscription.status === 'sin_iniciar') return 'free';
  return subscription.status === 'prueba' ? 'trialLimit' : 'extra';
}

/** Los escalones como los lee una persona: desde qué obra hasta cuál y a cuánto. */
export function extraTierRanges(
  config: PlanConfig,
): { from: number; to: number | null; unitUsd: number }[] {
  let from = config.includedProjects + 1;
  return config.extraTiers.map((tier) => {
    const range = { from, to: tier.upToProjects, unitUsd: tier.unitUsd };
    if (tier.upToProjects !== null) from = tier.upToProjects + 1;
    return range;
  });
}

/** ¿Tiene una suscripción de Stripe viva? Entonces se gestiona en el portal, no se abre otro pago. */
export function hasLiveCard(subscription: SubscriptionOverview | undefined): boolean {
  const status = subscription?.card.status;
  return Boolean(status && !['canceled', 'incomplete_expired'].includes(status));
}
