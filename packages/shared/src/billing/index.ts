/**
 * Las reglas de la suscripción, en un solo lugar.
 *
 * Mismo criterio que `permissions/`: la API y la UI preguntan acá y no
 * repiten la lógica. Y el de `finance.service.ts`: **nada derivado se
 * guarda**. Se guardan los hechos —cuándo empezó la prueba, qué períodos se
 * pagaron, cuándo se creó y archivó cada obra— y el estado, el acceso y el
 * monto de cada cobro se recalculan siempre.
 *
 * Todo trabaja con `Date` en UTC y es puro: sin `new Date()` adentro. El
 * "ahora" lo pasa quien llama, así los tests no dependen del reloj.
 *
 * Las reglas de negocio (acordadas con el dueño del producto):
 *
 * 1. Mes gratis desde el registro, o —si entró invitado— desde que crea su
 *    primera obra propia. Tope de 3 obras activas durante la prueba.
 * 2. Plan: $39/mes con 3 obras activas incluidas. Cada obra activa a partir
 *    de la cuarta suma $8/mes.
 * 3. Pagar durante la prueba NO hace perder días: el período pago arranca
 *    cuando termina la prueba.
 * 4. Salvo que pague para crear la cuarta obra durante la prueba: ahí la
 *    prueba termina ese día y arrancan juntos el plan y la extra, mes
 *    completo, sin prorrateo.
 * 5. Una extra creada a mitad de un período pago se prorratea por los días
 *    que le quedaban al período, y se cobra en la renovación siguiente.
 * 6. Archivar una obra no devuelve días: deja de cobrarse desde la próxima
 *    renovación. Y el lugar que deja ya está pago: si en el mismo período
 *    se crea otra, no se prorratea (sólo se prorratea lo que supera las
 *    extras pagadas por adelantado).
 * 7. Vencida = sólo lectura. Nunca se borra nada.
 * 8. Eliminar una obra es archivarla a efectos del cobro: deja de contar
 *    desde ese momento, pero lo ya usado se cobra (regla 6). Restaurarla es
 *    crearla de nuevo: cuenta desde que se restaura y, si supera lo pago, se
 *    prorratea como cualquier obra nueva (ver `billableWindows`).
 */

import type {
  ChargeLine,
  ChargeQuote,
  PlanCode,
  PlanConfig,
  PromoSummary,
  StripeSubscriptionStatus,
  SubscriptionOffer,
  SubscriptionPaymentStatus,
  SubscriptionStatus,
} from '../types/subscription.js';

export const PLAN = {
  basePriceUsd: 39,
  extraProjectPriceUsd: 8,
  includedProjects: 3,
  trialDays: 30,
  /** Cuánto sigue con acceso un pago en Bs pendiente o un cobro de Stripe fallido. */
  graceHours: 72,
} as const;

/**
 * Lo que regía antes del catálogo. Lo siguen pagando quienes ya pagaban
 * (`pricingFor`) y es lo que cobra Stripe, que todavía no sigue al catálogo.
 */
export const LEGACY_PLAN_CONFIG: PlanConfig = {
  basePriceUsd: PLAN.basePriceUsd,
  includedProjects: PLAN.includedProjects,
  trialDays: PLAN.trialDays,
  extraTiers: [{ upToProjects: null, unitUsd: PLAN.extraProjectPriceUsd }],
  unlimitedPriceUsd: null,
};

/**
 * La lista de fábrica, vigente hasta que un admin publique otra. Es la versión 1:
 * las publicadas arrancan en la 2. No se cambia: ya hay pagos congelados con ella.
 */
export const DEFAULT_PLAN_VERSION = 1;
export const DEFAULT_PLAN_CONFIG: PlanConfig = {
  basePriceUsd: 39,
  includedProjects: 3,
  trialDays: 30,
  extraTiers: [
    { upToProjects: 10, unitUsd: 8 },
    { upToProjects: 25, unitUsd: 6 },
    { upToProjects: null, unitUsd: 4 },
  ],
  unlimitedPriceUsd: 149,
};

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Suma meses de calendario. Si el día no existe en el mes de destino, cae en
 * el último: 31 de enero + 1 mes = 28 (o 29) de febrero. Sin esto el 31 de
 * enero + 1 daba 3 de marzo y el período "mensual" duraba 31 días un mes y
 * 28 el siguiente según cuándo se pagó.
 */
export function addMonths(date: Date, months: number): Date {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const day = Math.min(date.getUTCDate(), lastDay);
  return new Date(
    Date.UTC(
      y,
      m,
      day,
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds(),
      date.getUTCMilliseconds(),
    ),
  );
}

function addHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * HOUR_MS);
}

function maxDate(dates: (Date | null | undefined)[]): Date | null {
  let best: Date | null = null;
  for (const d of dates) if (d && (!best || d > best)) best = d;
  return best;
}

/** Las fechas de una prueba que arranca `now`. */
export function startTrial(
  now: Date,
  trialDays: number = PLAN.trialDays,
): { trialStartedAt: Date; trialEndsAt: Date } {
  return { trialStartedAt: now, trialEndsAt: new Date(now.getTime() + trialDays * DAY_MS) };
}

// ─────────────────────────────── Hechos ───────────────────────────────

/** Un período cubierto por un pago (en Bs o registrado desde Stripe). */
export interface PaidPeriodFact {
  start: Date;
  end: Date;
  status: SubscriptionPaymentStatus;
  /** Cuándo lo mandó el usuario. Desde acá corre la gracia de un pendiente. */
  submittedAt: Date;
  /** Cuántas obras extra se pagaron por adelantado en este período. */
  prepaidExtras?: number;
  /** Sin dato: Pro. */
  plan?: PlanCode;
  /** La lista de precios con la que se pagó. Sin dato: de antes del catálogo. */
  planVersion?: number | null;
  /** La promoción con la que se pagó (la línea `descuento` del pago). */
  promoCode?: string | null;
}

export interface StripeFact {
  status: StripeSubscriptionStatus;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
}

export interface SubscriptionFacts {
  /** `null` mientras no empezó: un invitado que todavía no creó obras. */
  trialStartedAt: Date | null;
  trialEndsAt: Date | null;
  /** Regla 4: pagó para crear la cuarta obra durante la prueba. */
  trialEndedEarlyAt?: Date | null;
  periods: PaidPeriodFact[];
  stripe?: StripeFact | null;
  /**
   * Plan ilimitado, asignado por un admin de la plataforma. Hecho guardado,
   * no un estado: si está, no vence, no se cobra y no tiene tope de obras.
   */
  unlimited?: boolean;
  /**
   * Cuándo el dueño aceptó la oferta de retención (`RETENTION_PROMO`) en vez de
   * darse de baja. Hecho guardado: una sola vez por Empresa.
   */
  retentionAcceptedAt?: Date | null;
}

/** Fin efectivo de la prueba: el original, o antes si se cortó por la regla 4. */
export function effectiveTrialEnd(facts: SubscriptionFacts): Date | null {
  if (!facts.trialEndsAt) return null;
  const early = facts.trialEndedEarlyAt;
  return early && early < facts.trialEndsAt ? early : facts.trialEndsAt;
}

/** Hasta cuándo está pago, sin contar la prueba ni la gracia. */
export function paidUntil(facts: SubscriptionFacts): Date | null {
  const approved = facts.periods.filter((p) => p.status === 'aprobado').map((p) => p.end);
  const stripe =
    facts.stripe && (facts.stripe.status === 'active' || facts.stripe.status === 'trialing')
      ? facts.stripe.currentPeriodEnd
      : null;
  return maxDate([...approved, stripe]);
}

/**
 * Desde cuándo arranca el próximo período pago: lo que sea más tarde entre
 * hoy y el fin de lo ya cubierto (prueba incluida). Es la regla 3: pagar
 * antes no hace perder días.
 */
export function nextPeriodStart(facts: SubscriptionFacts, now: Date): Date {
  return maxDate([now, effectiveTrialEnd(facts), paidUntil(facts)]) as Date;
}

export interface SubscriptionState {
  status: SubscriptionStatus;
  /** Sólo con un período pago que cubre hoy. */
  plan?: PlanCode;
  canWrite: boolean;
  /** Hasta cuándo puede escribir, gracia incluida. `null` en `sin_iniciar` o `vencida`. */
  accessUntil: Date | null;
  trialDaysLeft: number | null;
}

/**
 * ¿Hay un período pago que cubra este instante? Un período pago por
 * adelantado durante la prueba (regla 3) todavía NO cubre: arranca cuando
 * termina la prueba, y hasta entonces rige el tope de 3 obras.
 */
function coveredByPaidPeriod(facts: SubscriptionFacts, now: Date): boolean {
  const byPeriod = facts.periods.some(
    (p) => p.status === 'aprobado' && p.start <= now && now < p.end,
  );
  const byStripe =
    facts.stripe?.status === 'active' &&
    facts.stripe.currentPeriodStart <= now &&
    now < facts.stripe.currentPeriodEnd;
  return byPeriod || byStripe;
}

/** El estado de la suscripción en este momento. Derivado, nunca guardado. */
export function subscriptionState(facts: SubscriptionFacts, now: Date): SubscriptionState {
  if (facts.unlimited) {
    return { status: 'ilimitado', canWrite: true, accessUntil: null, trialDaysLeft: null };
  }

  const trialEnd = effectiveTrialEnd(facts);
  const paid = paidUntil(facts);

  if (coveredByPaidPeriod(facts, now)) {
    const plan = facts.periods.find(
      (p) => p.status === 'aprobado' && p.start <= now && now < p.end,
    )?.plan;
    return { status: 'activa', plan: plan ?? 'pro', canWrite: true, accessUntil: paid, trialDaysLeft: null };
  }

  if (trialEnd && facts.trialStartedAt && now < trialEnd) {
    const daysLeft = Math.ceil((trialEnd.getTime() - now.getTime()) / DAY_MS);
    // Si ya pagó por adelantado, el acceso sigue después de la prueba.
    const accessUntil = maxDate([trialEnd, paid]);
    return { status: 'prueba', canWrite: true, accessUntil, trialDaysLeft: daysLeft };
  }

  // Un pago en Bs mandado y sin revisar: acceso completo durante la gracia.
  const pendingGraceEnds = maxDate(
    facts.periods
      .filter((p) => p.status === 'pendiente')
      .map((p) => addHours(p.submittedAt, PLAN.graceHours)),
  );
  if (pendingGraceEnds && now < pendingGraceEnds) {
    return { status: 'en_revision', canWrite: true, accessUntil: pendingGraceEnds, trialDaysLeft: null };
  }

  // Stripe no pudo cobrar la renovación y está reintentando.
  if (facts.stripe?.status === 'past_due') {
    const graceEnds = addHours(facts.stripe.currentPeriodStart, PLAN.graceHours);
    if (now < graceEnds) {
      return { status: 'pago_fallido', canWrite: true, accessUntil: graceEnds, trialDaysLeft: null };
    }
  }

  if (!facts.trialStartedAt && !paid) {
    // Nunca empezó: puede crear su primera obra, y eso le arranca la prueba.
    return { status: 'sin_iniciar', canWrite: true, accessUntil: null, trialDaysLeft: null };
  }

  return { status: 'vencida', canWrite: false, accessUntil: null, trialDaysLeft: null };
}

// ─────────────────────────────── Obras ───────────────────────────────

export interface BillableProject {
  id: string;
  createdAt: Date;
  archivedAt?: Date | null;
}

/** Un tramo de la papelera: desde que se eliminó hasta que se restauró. */
export interface TrashedPeriod {
  from: Date;
  to: Date;
}

export interface ProjectLifecycle {
  id: string;
  createdAt: Date;
  archivedAt?: Date | null;
  /** Si está en la papelera ahora: desde cuándo. */
  deletedAt?: Date | null;
  /** Veces que estuvo en la papelera y volvió. */
  trashedPeriods?: TrashedPeriod[];
}

/**
 * La vida de una obra como obras facturables: **un tramo por cada vez que
 * estuvo en pie**. Una obra que nunca se eliminó es un solo tramo; una que se
 * eliminó y se restauró son dos, y el segundo "nace" al restaurar.
 *
 * Es lo que hace que eliminar no sea un agujero de facturación:
 * - eliminar cierra el tramo, no lo borra — lo usado hasta ahí se sigue
 *   cobrando, igual que si se archivara (regla 6);
 * - restaurar abre un tramo nuevo, que `quoteCharge` trata como una obra
 *   creada ese día: se prorratea si supera lo pago. Nadie recupera una
 *   cuarta obra gratis, ni la elimina el día 29 para no pagarla.
 *
 * Los tramos siguientes al primero llevan el id `<id>#<n>` para que sean
 * obras distintas ante el resto de las reglas.
 */
export function billableWindows(project: ProjectLifecycle): BillableProject[] {
  const trashed = [...(project.trashedPeriods ?? [])].sort(
    (a, b) => a.from.getTime() - b.from.getTime(),
  );
  const archivedAt = project.archivedAt ?? null;

  // Dónde arranca y dónde termina cada tramo, antes de aplicar archivado/papelera final.
  const raw: Array<{ start: Date; end: Date | null }> = [];
  let start = project.createdAt;
  for (const period of trashed) {
    raw.push({ start, end: period.from });
    start = period.to;
  }
  raw.push({ start, end: project.deletedAt ?? null });

  const earliest = (a: Date | null, b: Date | null) =>
    a && b ? (a < b ? a : b) : (a ?? b);

  return raw
    .map(({ start, end }, index) => ({
      start,
      end: earliest(end, archivedAt),
      index,
    }))
    .filter(({ start, end }) => !end || end > start)
    .map(({ start, end, index }) => ({
      id: index === 0 ? project.id : `${project.id}#${index + 1}`,
      createdAt: start,
      archivedAt: end,
    }));
}

function isActiveAt(project: BillableProject, at: Date): boolean {
  return project.createdAt <= at && (!project.archivedAt || project.archivedAt > at);
}

/** Cuántas obras estaban activas en ese instante. */
export function activeProjectsAt(projects: BillableProject[], at: Date): number {
  return projects.filter((p) => isActiveAt(p, at)).length;
}

/**
 * ¿Esta obra nació como extra? Lo es si al crearla ya había 3 activas.
 * Desempata por id cuando dos se crean en el mismo milisegundo, así el
 * resultado no depende del orden en que llegan de la base.
 */
function activeBefore(project: BillableProject, projects: BillableProject[]): number {
  return projects.filter(
    (other) =>
      other.id !== project.id &&
      isActiveAt(other, project.createdAt) &&
      (other.createdAt < project.createdAt ||
        (other.createdAt.getTime() === project.createdAt.getTime() && other.id < project.id)),
  ).length;
}

export type CreateProjectDecision =
  | { allowed: true; startsTrial: boolean; isExtra: boolean }
  | { allowed: false; code: 'SUBSCRIPTION_REQUIRED' | 'PAID_PLAN_REQUIRED' };

/**
 * ¿Puede crear una obra más?
 *
 * - Vencida → no (`SUBSCRIPTION_REQUIRED`).
 * - En prueba con 3 activas → no hasta activar el plan (`PAID_PLAN_REQUIRED`):
 *   la cuarta obra es lo que corta la prueba (regla 4).
 * - Con plan, la cuarta en adelante sí, y se marca como extra.
 * - Cortesía o plan Ilimitado: siempre, y ninguna obra es extra.
 */
export function canCreateProject(
  state: SubscriptionState,
  activeProjects: number,
  config: Pick<PlanConfig, 'includedProjects'> = LEGACY_PLAN_CONFIG,
): CreateProjectDecision {
  if (!state.canWrite) return { allowed: false, code: 'SUBSCRIPTION_REQUIRED' };

  const atLimit = activeProjects >= config.includedProjects;

  if (state.status === 'ilimitado' || state.plan === 'unlimited') {
    return { allowed: true, startsTrial: false, isExtra: false };
  }
  if (state.status === 'sin_iniciar') return { allowed: true, startsTrial: true, isExtra: false };
  if (state.status === 'prueba' && atLimit) return { allowed: false, code: 'PAID_PLAN_REQUIRED' };

  return { allowed: true, startsTrial: false, isExtra: atLimit };
}

// ─────────────────────────────── Cobros ───────────────────────────────

export interface ChargeInput {
  periodStart: Date;
  /** Las obras de la Empresa, activas y archivadas. */
  projects: BillableProject[];
  /** La lista de precios que rige este cobro (`pricingFor`). */
  config?: PlanConfig;
  plan?: PlanCode;
  /**
   * El período pago anterior, si lo hubo. Sin él no hay prorrateo: es el
   * caso de quien sale de la prueba, donde plan y extras arrancan juntos el
   * mismo día (regla 4).
   */
  previousPeriod?: {
    start: Date;
    end: Date;
    /**
     * Extras que ya se pagaron por adelantado en ese período. Sin el dato se
     * deducen de las obras activas al arrancarlo. Hace falta explícito cuando
     * se activó el plan desde la prueba para crear la cuarta: esa extra se
     * pagó antes de que la obra existiera.
     */
    prepaidExtras?: number;
    /** Con Ilimitado no hubo extras que prorratear. */
    plan?: PlanCode;
    /** Lo creado en ese período se cobra a los precios de ese período. */
    config?: PlanConfig;
  } | null;
  /** Una promoción que rige este período (`promoDiscountFor`). */
  discount?: PromoDiscount | null;
}

/** El precio de la obra número `position`, según el escalón en que cae. */
export function extraUnitPrice(config: PlanConfig, position: number): number {
  const tier = config.extraTiers.find((t) => t.upToProjects === null || position <= t.upToProjects);
  if (!tier) throw new Error('La lista de precios no tiene un escalón sin tope');
  return tier.unitUsd;
}

/** Una línea por escalón: la 4ª a la 10ª a un precio, de la 11ª en adelante a otro. */
function extraLines(config: PlanConfig, activeProjects: number): ChargeLine[] {
  const lines: ChargeLine[] = [];
  let from = config.includedProjects + 1;
  for (const tier of config.extraTiers) {
    const to = Math.min(activeProjects, tier.upToProjects ?? activeProjects);
    if (to < from) continue;
    const quantity = to - from + 1;
    lines.push({
      kind: 'extra',
      quantity,
      unitUsd: tier.unitUsd,
      amountUsd: round2(quantity * tier.unitUsd),
    });
    from = to + 1;
  }
  return lines;
}

function planLines(config: PlanConfig, plan: PlanCode, activeProjects: number): ChargeLine[] {
  if (plan === 'unlimited') {
    if (config.unlimitedPriceUsd === null) throw new Error('Esta lista no ofrece el plan Ilimitado');
    const unitUsd = config.unlimitedPriceUsd;
    return [{ kind: 'unlimited', quantity: 1, unitUsd, amountUsd: unitUsd }];
  }
  return [
    { kind: 'base', quantity: 1, unitUsd: config.basePriceUsd, amountUsd: config.basePriceUsd },
    ...extraLines(config, activeProjects),
  ];
}

export type PricingSource = { plan: PlanCode; version: number | null | 'current' };

/**
 * Qué lista de precios rige el próximo cobro. Quien ya paga mantiene la suya
 * mientras no corte la continuidad (se renueva antes de que termine la gracia);
 * quien corta, paga por primera vez o cambia de plan entra a la vigente.
 */
export function pricingFor(
  facts: SubscriptionFacts,
  now: Date,
  requested?: PlanCode,
): PricingSource {
  const last = facts.periods
    .filter((p) => p.status === 'aprobado')
    .reduce<PaidPeriodFact | null>((best, p) => (!best || p.end > best.end ? p : best), null);

  if (!last || now >= addHours(last.end, PLAN.graceHours)) {
    return { plan: requested ?? 'pro', version: 'current' };
  }

  const keptPlan = last.plan ?? 'pro';
  const plan = requested ?? keptPlan;
  return plan === keptPlan ? { plan, version: last.planVersion ?? null } : { plan, version: 'current' };
}

/**
 * Lo que se cobra por un período que arranca en `periodStart`:
 *
 * - el plan: Pro más sus extras, o Ilimitado a precio fijo;
 * - en Pro, cada obra activa al arrancar más allá de las incluidas, mes
 *   completo y al precio de su escalón (graduado: sumar una obra nunca baja
 *   la factura);
 * - el prorrateo de las extras que se crearon durante el período anterior,
 *   por los días que le quedaban. Si después se archivaron igual se cobran:
 *   archivar no devuelve días (regla 6).
 */
export function quoteCharge(input: ChargeInput): ChargeQuote {
  const { periodStart, projects, previousPeriod } = input;
  const config = input.config ?? LEGACY_PLAN_CONFIG;
  const periodEnd = addMonths(periodStart, 1);
  const lines = planLines(config, input.plan ?? 'pro', activeProjectsAt(projects, periodStart));

  if (previousPeriod && previousPeriod.plan !== 'unlimited') {
    const previousConfig = previousPeriod.config ?? config;
    const included = previousConfig.includedProjects;
    const length = previousPeriod.end.getTime() - previousPeriod.start.getTime();
    const prepaid =
      previousPeriod.prepaidExtras ??
      Math.max(0, activeProjectsAt(projects, previousPeriod.start) - included);
    const paidSlots = included + prepaid;
    const createdDuring = projects
      .filter((p) => p.createdAt > previousPeriod.start && p.createdAt < previousPeriod.end)
      .filter((p) => activeBefore(p, projects) >= paidSlots)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));

    for (const project of createdDuring) {
      const remaining = previousPeriod.end.getTime() - project.createdAt.getTime();
      const unitUsd = extraUnitPrice(previousConfig, activeBefore(project, projects) + 1);
      lines.push({
        kind: 'prorrateo',
        quantity: 1,
        unitUsd,
        amountUsd: round2((unitUsd * remaining) / length),
        projectId: project.id,
        days: Math.ceil(remaining / DAY_MS),
      });
    }
  }

  if (input.discount) {
    const subtotal = lines.reduce((sum, line) => sum + line.amountUsd, 0);
    lines.push({
      kind: 'descuento',
      quantity: 1,
      unitUsd: 0,
      amountUsd: -discountOf(subtotal, input.discount.percentOff),
      promoCode: input.discount.code,
      percentOff: input.discount.percentOff,
    });
  }

  return {
    periodStart: periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
    lines,
    totalUsd: round2(lines.reduce((sum, line) => sum + line.amountUsd, 0)),
  };
}

function discountOf(amount: number, percentOff: number): number {
  return round2((amount * percentOff) / 100);
}

function discounted(amount: number, discount: PromoDiscount | null | undefined): number {
  return discount ? round2(amount - discountOf(amount, discount.percentOff)) : amount;
}

/**
 * Lo que costaría cada opción hoy, para que la UI no repita la cuenta.
 *
 * `config` es la lista que rige el próximo cobro de esta Empresa; `catalog`, la
 * vigente para quien entra o cambia de plan.
 */
export function subscriptionOffer(input: {
  config: PlanConfig;
  catalog: PlanConfig;
  projects: BillableProject[];
  state: SubscriptionState;
  now: Date;
  /** La promoción que rige el próximo cobro de esta Empresa. */
  discount?: PromoDiscount | null;
}): SubscriptionOffer {
  const { config, catalog, projects, state, now, discount } = input;
  const proTotal = (charged: BillableProject[]) =>
    quoteCharge({
      periodStart: now,
      projects: charged,
      config: catalog,
      plan: 'pro',
      previousPeriod: null,
      discount,
    }).totalUsd;
  const onUnlimited = state.status === 'ilimitado' || state.plan === 'unlimited';
  const position = activeProjectsAt(projects, now) + 1;
  const unlimitedUsd = state.plan === 'unlimited' ? config.unlimitedPriceUsd : catalog.unlimitedPriceUsd;

  return {
    config,
    proTodayUsd: proTotal(projects),
    proWithNextProjectUsd: proTotal([...projects, { id: 'proxima-obra', createdAt: now, archivedAt: null }]),
    nextProjectUsd:
      onUnlimited || position <= config.includedProjects
        ? 0
        : discounted(extraUnitPrice(config, position), discount),
    unlimitedUsd,
    discount: discount
      ? {
          percentOff: discount.percentOff,
          baseUsd: discounted(config.basePriceUsd, discount),
          unlimitedUsd: unlimitedUsd === null ? null : discounted(unlimitedUsd, discount),
        }
      : null,
  };
}

// ─────────────────────────────── Promoción ───────────────────────────────

export interface PromoCampaign {
  code: string;
  percentOff: number;
  /** Cuántos períodos mensuales lleva el descuento, desde el primero pagado con la promo. */
  months: number;
  /** Desde cuándo se puede tomar, inclusive. */
  startsAt: Date;
  /** Hasta cuándo, exclusivo. */
  endsAt: Date;
  /** `YYYY-MM-DD` en Caracas: el último día, para los textos. */
  lastDay: string;
}

export interface PromoDiscount {
  code: string;
  percentOff: number;
}

/**
 * Lanzamiento: quien paga entre el 19 de diciembre de 2026 y el 28 de febrero
 * de 2027 (hora de Caracas) lleva 50% en sus primeros 12 meses. Vale para todos
 * los dueños —también para quien ya pagaba—, en Pro con sus extras y en
 * Ilimitado.
 *
 * **Tomarla es pagar dentro de la ventana**: el pago congela la línea
 * `descuento` y ese hecho es lo que se lee después. Un pago rechazado no cuenta;
 * si lo rechazan después de la ventana, el próximo ya va sin descuento.
 */
export const LAUNCH_PROMO: PromoCampaign = {
  code: 'lanzamiento-2027',
  percentOff: 50,
  months: 12,
  startsAt: new Date('2026-12-19T04:00:00.000Z'),
  endsAt: new Date('2027-03-01T04:00:00.000Z'),
  lastDay: '2027-02-28',
};

/**
 * Con una suscripción de tarjeta viva no hay promo: Stripe cobra sus precios y no
 * sabe del descuento. Mostrarlo sería prometer un cobro que no ocurre.
 */
function hasLiveCard(facts: SubscriptionFacts): boolean {
  const status = facts.stripe?.status;
  return Boolean(status && status !== 'canceled' && status !== 'incomplete_expired');
}

function promoWindowOpen(promo: PromoCampaign, now: Date): boolean {
  return now >= promo.startsAt && now < promo.endsAt;
}

/** Hasta cuándo rige el descuento de quien ya la tomó: 12 meses desde su primer período con la promo. */
function promoUntil(facts: SubscriptionFacts, promo: PromoCampaign): Date | null {
  const first = facts.periods
    .filter((p) => p.promoCode === promo.code && p.status !== 'rechazado')
    .reduce<PaidPeriodFact | null>((best, p) => (!best || p.start < best.start ? p : best), null);
  return first ? addMonths(first.start, promo.months) : null;
}

/**
 * ¿Lleva descuento el período que arranca en `periodStart`, si se paga `now`?
 *
 * - Ya la tomó: sí, mientras el período arranque antes de cumplir los meses.
 *   Pasada la ventana igual: lo que se tomó se respeta.
 * - No la tomó: sí, si paga dentro de la ventana (aunque el período arranque
 *   después, como quien paga en la prueba).
 * - La cortesía de un admin no paga: no hay nada que descontar.
 * - Con tarjeta viva tampoco: Stripe no aplica el descuento.
 */
export function promoDiscountFor(
  facts: SubscriptionFacts,
  periodStart: Date,
  now: Date,
  promo: PromoCampaign = LAUNCH_PROMO,
): PromoDiscount | null {
  if (facts.unlimited || hasLiveCard(facts)) return null;
  const until = promoUntil(facts, promo);
  const applies = until ? periodStart < until : promoWindowOpen(promo, now);
  return applies ? { code: promo.code, percentOff: promo.percentOff } : null;
}

/** La promoción como la muestra la UI. `null` si no hay ninguna para esta Empresa. */
export function promoSummary(
  facts: SubscriptionFacts,
  now: Date,
  promo: PromoCampaign = LAUNCH_PROMO,
): PromoSummary | null {
  if (facts.unlimited || hasLiveCard(facts)) return null;
  const base = {
    code: promo.code,
    percentOff: promo.percentOff,
    months: promo.months,
    endsAt: promo.endsAt.toISOString(),
    lastDay: promo.lastDay,
  };
  const until = promoUntil(facts, promo);
  if (until) {
    return now < until ? { ...base, enrolled: true, discountUntil: until.toISOString() } : null;
  }
  return promoWindowOpen(promo, now) ? { ...base, enrolled: false, discountUntil: null } : null;
}

/**
 * Dólares a bolívares con la tasa BCV. Se redondea UNA vez, al final: la tasa
 * viene con 8 decimales y recortarla antes de multiplicar corre el monto.
 */
export function usdToBolivares(usd: number, bcvRate: number): number {
  return round2(usd * bcvRate);
}

/**
 * ¿La tasa nueva es creíble frente a la anterior? Un salto de más del 20% de
 * un día para otro es mucho más probable que sea un error de lectura del
 * sitio del BCV que una devaluación, y cobrar con esa tasa es cobrar mal.
 */
export function isPlausibleRate(next: number, previous: number | null, maxChange = 0.2): boolean {
  if (!Number.isFinite(next) || next <= 0) return false;
  if (previous === null || previous <= 0) return true;
  return Math.abs(next - previous) / previous <= maxChange;
}

// ─────────────────────────────── Recordatorios ───────────────────────────────

/** Días antes del fin del plan Gratis en que se avisa por mail. */
export const TRIAL_REMINDER_DAYS = [7, 3, 1] as const;

/**
 * Días de calendario (Caracas) antes del fin de un plan ya pago.
 * `0` es el mismo día del vencimiento, mientras el plan sigue activo.
 */
export const PAID_REMINDER_DAYS = [2, 0] as const;

export type SubscriptionReminder =
  | { kind: 'trial_ending'; key: string; daysLeft: number; trialEndsAt: Date }
  | { kind: 'paid_ending'; key: string; daysLeft: 2 | 0; periodEndsAt: Date }
  | { kind: 'expired'; key: string; expiredAt: Date; hadPaidPlan: boolean };

/** Día civil en Caracas, `YYYY-MM-DD`. Los recordatorios se cuentan así: la tarea corre a las 9 de allá. */
function caracasDay(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Caracas',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/** Días de calendario en Caracas desde `now` hasta `end`. Negativo si `end` ya pasó. */
function calendarDaysUntil(now: Date, end: Date): number {
  const startMs = Date.parse(`${caracasDay(now)}T00:00:00Z`);
  const endMs = Date.parse(`${caracasDay(end)}T00:00:00Z`);
  return Math.round((endMs - startMs) / DAY_MS);
}

/** La tarjeta va a renovar sola: avisar "tu plan vence" sería ruido. */
function cardWillRenew(facts: SubscriptionFacts): boolean {
  const status = facts.stripe?.status;
  return status === 'active' || status === 'trialing';
}

/**
 * ¿Qué mail de recordatorio le toca hoy a esta suscripción? `null` si ninguno.
 *
 * `sentKeys` son los que ya se mandaron (se guardan en la suscripción): cada
 * aviso sale una sola vez aunque la tarea corra varias veces por día.
 *
 * - **Fin del plan Gratis**, a 7, 3 y 1 día. Si la tarea no corrió unos días,
 *   sale sólo el que corresponde hoy, no los atrasados de golpe. No se avisa a
 *   quien ya dejó pago lo que sigue (período pago o tarjeta cargada): ya
 *   resolvió, el mail sería ruido.
 * - **Plan ya pago** (bolívares, o una tarjeta que no va a renovar): dos días
 *   antes y el mismo día del vencimiento, en el calendario de Caracas. La
 *   clave lleva la fecha de ese vencimiento, así el mes siguiente se avisa
 *   de nuevo. Con tarjeta activa no se avisa: Stripe cobra solo.
 * - **Vencida**: una vez por vencimiento. Si había un plan pago, el mail pide
 *   reactivarlo; si sólo era el mes gratis, el de siempre. La clave lleva la
 *   fecha en que venció, así si renueva y vuelve a vencer, se avisa de nuevo.
 */
export function dueReminder(
  facts: SubscriptionFacts,
  now: Date,
  sentKeys: readonly string[],
): SubscriptionReminder | null {
  const state = subscriptionState(facts, now);
  const trialEnd = effectiveTrialEnd(facts);
  const paid = paidUntil(facts);

  if (state.status === 'activa' && paid && !cardWillRenew(facts)) {
    const daysLeft = calendarDaysUntil(now, paid);
    if (daysLeft === 2 || daysLeft === 0) {
      const key = `paid-${daysLeft}-${caracasDay(paid)}`;
      if (!sentKeys.includes(key)) {
        return { kind: 'paid_ending', key, daysLeft, periodEndsAt: paid };
      }
    }
    return null;
  }

  if (state.status === 'prueba' && trialEnd && state.trialDaysLeft !== null) {
    const alreadyPaidAhead =
      (paid !== null && paid > trialEnd) ||
      facts.stripe?.status === 'trialing' ||
      facts.stripe?.status === 'active';
    if (alreadyPaidAhead) return null;

    // El escalón más chico que todavía alcanza a los días que quedan.
    const bucket = [...TRIAL_REMINDER_DAYS]
      .sort((a, b) => a - b)
      .find((days) => state.trialDaysLeft! <= days);
    if (bucket === undefined) return null;

    const key = `trial-${bucket}`;
    if (sentKeys.includes(key)) return null;
    return { kind: 'trial_ending', key, daysLeft: state.trialDaysLeft, trialEndsAt: trialEnd };
  }

  if (state.status === 'vencida') {
    const expiredAt = maxDate([trialEnd, paid]);
    if (!expiredAt) return null;
    const key = `expired-${expiredAt.toISOString().slice(0, 10)}`;
    if (sentKeys.includes(key)) return null;
    return { kind: 'expired', key, expiredAt, hadPaidPlan: paid !== null };
  }

  return null;
}

// ─────────────────────────────── Extensión de la prueba ───────────────────────────────

/** Días que un admin puede regalar de una vez (`trial:extend`). */
export const TRIAL_EXTENSION_DAYS = { min: 15, max: 20 } as const;

/** Claves de `remindersSent` de los avisos de fin de prueba (`trial-7`, `trial-3`, `trial-1`). */
export const TRIAL_REMINDER_KEYS: readonly string[] = TRIAL_REMINDER_DAYS.map((days) => `trial-${days}`);

export type TrialExtensionRefusal =
  /** Los días están fuera de `TRIAL_EXTENSION_DAYS` o no son enteros. */
  | 'invalid_days'
  /** Nunca creó una obra: no hay prueba que extender. */
  | 'not_started'
  /** Plan ilimitado: no vence. */
  | 'unlimited'
  /** Tiene pago (o tarjeta) que cubre hoy o lo que sigue: alargar la prueba le pisaría días pagos. */
  | 'paid';

export type TrialExtension =
  | { ok: true; trialEndsAt: Date; previousEnd: Date; wasExpired: boolean }
  | { ok: false; reason: TrialExtensionRefusal };

/**
 * Regalar días de prueba. Se suman a lo que quede de la prueba, o a partir de
 * hoy si ya venció: quien vuelve después de un mes no recibe días que ya
 * pasaron. Sólo a quien está en prueba o venció; a quien tiene algo pago se
 * le pisarían días que pagó.
 *
 * Quien llama guarda `trialEndsAt`, limpia `trialEndedEarlyAt` (si no, el
 * corte viejo le seguiría ganando a la fecha nueva) y saca `TRIAL_REMINDER_KEYS`
 * de `remindersSent`, para que los avisos de fin de prueba vuelvan a salir
 * antes de la fecha nueva.
 */
export function extendTrial(facts: SubscriptionFacts, days: number, now: Date): TrialExtension {
  if (!Number.isInteger(days) || days < TRIAL_EXTENSION_DAYS.min || days > TRIAL_EXTENSION_DAYS.max) {
    return { ok: false, reason: 'invalid_days' };
  }
  if (facts.unlimited) return { ok: false, reason: 'unlimited' };

  const trialEnd = effectiveTrialEnd(facts);
  if (!facts.trialStartedAt || !trialEnd) return { ok: false, reason: 'not_started' };

  const paid = paidUntil(facts);
  const stripeStatus = facts.stripe?.status;
  if ((paid && paid > now) || stripeStatus === 'active' || stripeStatus === 'trialing' || stripeStatus === 'past_due') {
    return { ok: false, reason: 'paid' };
  }

  const pendingReview = facts.periods.some((p) => p.status === 'pendiente');
  if (pendingReview) return { ok: false, reason: 'paid' };

  const from = trialEnd > now ? trialEnd : now;
  return {
    ok: true,
    trialEndsAt: new Date(from.getTime() + days * DAY_MS),
    previousEnd: trialEnd,
    wasExpired: trialEnd <= now,
  };
}

// ─────────────────────────── Oferta de retención ───────────────────────────

/**
 * Antes de darse de baja, al dueño que paga en Bs o USDT se le ofrece 20% en
 * sus próximos 3 meses. **Tomarla es aceptarla**: queda el hecho
 * `retentionAcceptedAt` y el descuento corre desde el primer período pagado
 * después. Una sola vez por Empresa.
 */
export const RETENTION_PROMO = {
  code: 'retencion-baja',
  percentOff: 20,
  months: 3,
} as const;

function retentionDiscountFor(facts: SubscriptionFacts, periodStart: Date): PromoDiscount | null {
  if (!facts.retentionAcceptedAt || facts.unlimited || hasLiveCard(facts)) return null;
  const first = facts.periods
    .filter((p) => p.promoCode === RETENTION_PROMO.code && p.status !== 'rechazado')
    .reduce<PaidPeriodFact | null>((best, p) => (!best || p.start < best.start ? p : best), null);
  if (first && periodStart >= addMonths(first.start, RETENTION_PROMO.months)) return null;
  return { code: RETENTION_PROMO.code, percentOff: RETENTION_PROMO.percentOff };
}

/**
 * El descuento que lleva el período: el de lanzamiento si rige, si no el de
 * retención. No se suman.
 */
export function bestDiscountFor(facts: SubscriptionFacts, periodStart: Date, now: Date): PromoDiscount | null {
  return promoDiscountFor(facts, periodStart, now) ?? retentionDiscountFor(facts, periodStart);
}

/**
 * ¿Se le ofrece la retención a este dueño antes de la baja? Sólo si paga (tiene
 * un período aprobado), no con tarjeta viva (Stripe no aplica el descuento), sin
 * ilimitado, sin haberla tomado antes y sin otro descuento que ya le rija.
 */
export function retentionOfferEligible(facts: SubscriptionFacts, now: Date): boolean {
  if (facts.unlimited || hasLiveCard(facts) || facts.retentionAcceptedAt) return false;
  if (!facts.periods.some((p) => p.status === 'aprobado')) return false;
  return promoDiscountFor(facts, now, now) === null;
}
