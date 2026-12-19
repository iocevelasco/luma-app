import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PLAN_CONFIG,
  LAUNCH_PROMO,
  promoDiscountFor,
  promoSummary,
  quoteCharge,
  subscriptionOffer,
  subscriptionState,
  type BillableProject,
  type PaidPeriodFact,
  type SubscriptionFacts,
} from './index';

const d = (iso: string) => new Date(iso);
const INSIDE = d('2027-01-15T12:00:00Z');
const AFTER = d('2027-03-02T12:00:00Z');

function facts(periods: PaidPeriodFact[] = [], extra: Partial<SubscriptionFacts> = {}): SubscriptionFacts {
  return { trialStartedAt: d('2026-10-01T00:00:00Z'), trialEndsAt: d('2026-10-31T00:00:00Z'), periods, ...extra };
}

function paid(startIso: string, endIso: string, promoCode: string | null = null): PaidPeriodFact {
  return { start: d(startIso), end: d(endIso), status: 'aprobado', submittedAt: d(startIso), promoCode };
}

const projects = (n: number): BillableProject[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, createdAt: d('2026-10-01T00:00:00Z'), archivedAt: null }));

describe('promoDiscountFor', () => {
  it('dentro de la ventana, quien nunca la tomó lleva el descuento', () => {
    expect(promoDiscountFor(facts(), d('2027-01-15T00:00:00Z'), INSIDE)).toEqual({
      code: LAUNCH_PROMO.code,
      percentOff: 50,
    });
  });

  it('la ventana cierra el 28 de febrero a medianoche de Caracas', () => {
    expect(promoDiscountFor(facts(), AFTER, d('2027-03-01T03:59:59Z'))).not.toBeNull();
    expect(promoDiscountFor(facts(), AFTER, d('2027-03-01T04:00:00Z'))).toBeNull();
    expect(promoDiscountFor(facts(), AFTER, d('2026-12-19T03:59:59Z'))).toBeNull();
  });

  it('quien la tomó la conserva pasada la ventana, 12 períodos desde el primero', () => {
    const taken = facts([paid('2027-02-10T00:00:00Z', '2027-03-10T00:00:00Z', LAUNCH_PROMO.code)]);
    expect(promoDiscountFor(taken, d('2027-03-10T00:00:00Z'), AFTER)).not.toBeNull();
    expect(promoDiscountFor(taken, d('2028-01-10T00:00:00Z'), AFTER)).not.toBeNull();
    expect(promoDiscountFor(taken, d('2028-02-10T00:00:00Z'), AFTER)).toBeNull();
  });

  it('un pago con la promo rechazado no cuenta como tomada', () => {
    const rejected = facts([
      { ...paid('2027-02-10T00:00:00Z', '2027-03-10T00:00:00Z', LAUNCH_PROMO.code), status: 'rechazado' },
    ]);
    expect(promoDiscountFor(rejected, d('2027-03-10T00:00:00Z'), AFTER)).toBeNull();
  });

  it('con una suscripción de tarjeta viva no hay promo (Stripe no la aplica)', () => {
    const card = (status: 'active' | 'canceled') =>
      facts([], {
        stripe: {
          status,
          currentPeriodStart: d('2027-01-01T00:00:00Z'),
          currentPeriodEnd: d('2027-02-01T00:00:00Z'),
        },
      });
    expect(promoDiscountFor(card('active'), INSIDE, INSIDE)).toBeNull();
    expect(promoSummary(card('active'), INSIDE)).toBeNull();
    expect(promoDiscountFor(card('canceled'), INSIDE, INSIDE)).not.toBeNull();
  });

  it('la cortesía de un admin no lleva descuento', () => {
    expect(promoDiscountFor(facts([], { unlimited: true }), INSIDE, INSIDE)).toBeNull();
  });
});

describe('quoteCharge con descuento', () => {
  it('descuenta la mitad de todo, extras incluidas', () => {
    const quote = quoteCharge({
      periodStart: INSIDE,
      projects: projects(5),
      config: DEFAULT_PLAN_CONFIG,
      discount: { code: LAUNCH_PROMO.code, percentOff: 50 },
    });
    // $39 + 2 extras × $8 = $55 → $27,50
    expect(quote.lines.at(-1)).toMatchObject({ kind: 'descuento', amountUsd: -27.5, percentOff: 50 });
    expect(quote.totalUsd).toBe(27.5);
  });

  it('Ilimitado a mitad de precio', () => {
    const quote = quoteCharge({
      periodStart: INSIDE,
      projects: projects(30),
      config: DEFAULT_PLAN_CONFIG,
      plan: 'unlimited',
      discount: { code: LAUNCH_PROMO.code, percentOff: 50 },
    });
    expect(quote.totalUsd).toBe(74.5);
  });

  it('sin descuento no agrega línea', () => {
    const quote = quoteCharge({ periodStart: INSIDE, projects: projects(1), config: DEFAULT_PLAN_CONFIG });
    expect(quote.lines.some((l) => l.kind === 'descuento')).toBe(false);
  });
});

describe('subscriptionOffer con descuento', () => {
  it('trae los precios con descuento y los totales ya descontados', () => {
    const f = facts();
    const offer = subscriptionOffer({
      config: DEFAULT_PLAN_CONFIG,
      catalog: DEFAULT_PLAN_CONFIG,
      projects: projects(4),
      state: subscriptionState(f, INSIDE),
      now: INSIDE,
      discount: { code: LAUNCH_PROMO.code, percentOff: 50 },
    });
    expect(offer.discount).toEqual({ percentOff: 50, baseUsd: 19.5, unlimitedUsd: 74.5 });
    expect(offer.proTodayUsd).toBe(23.5);
    expect(offer.nextProjectUsd).toBe(4);
    expect(offer.unlimitedUsd).toBe(149);
  });
});

describe('promoSummary', () => {
  it('disponible dentro de la ventana', () => {
    expect(promoSummary(facts(), INSIDE)).toMatchObject({ enrolled: false, discountUntil: null, percentOff: 50 });
  });

  it('tomada: dice hasta cuándo', () => {
    const taken = facts([paid('2027-01-20T00:00:00Z', '2027-02-20T00:00:00Z', LAUNCH_PROMO.code)]);
    expect(promoSummary(taken, AFTER)).toMatchObject({
      enrolled: true,
      discountUntil: '2028-01-20T00:00:00.000Z',
    });
    expect(promoSummary(taken, d('2028-01-21T00:00:00Z'))).toBeNull();
  });

  it('pasada la ventana y sin tomarla, no hay promoción', () => {
    expect(promoSummary(facts(), AFTER)).toBeNull();
  });
});
