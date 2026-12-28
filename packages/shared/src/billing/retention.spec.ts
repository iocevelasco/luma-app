import { describe, expect, it } from 'vitest';
import {
  RETENTION_PROMO,
  bestDiscountFor,
  retentionOfferEligible,
  type PaidPeriodFact,
  type SubscriptionFacts,
} from './index';

const d = (iso: string) => new Date(iso);
// Fuera de la ventana de lanzamiento.
const NOW = d('2027-04-10T12:00:00Z');

function facts(periods: PaidPeriodFact[], extra: Partial<SubscriptionFacts> = {}): SubscriptionFacts {
  return { trialStartedAt: d('2026-10-01T00:00:00Z'), trialEndsAt: d('2026-10-31T00:00:00Z'), periods, ...extra };
}
const paid = (start: string, end: string, promoCode: string | null = null): PaidPeriodFact => ({
  start: d(start), end: d(end), status: 'aprobado', submittedAt: d(start), promoCode,
});
const april = paid('2027-03-15T00:00:00Z', '2027-04-15T00:00:00Z');

describe('retentionOfferEligible', () => {
  it('se ofrece al dueño que paga, sin otro descuento', () => {
    expect(retentionOfferEligible(facts([april]), NOW)).toBe(true);
  });
  it('no a quien nunca pagó', () => {
    expect(retentionOfferEligible(facts([]), NOW)).toBe(false);
  });
  it('no con tarjeta viva', () => {
    const stripe = { status: 'active' as const, currentPeriodStart: NOW, currentPeriodEnd: NOW };
    expect(retentionOfferEligible(facts([april], { stripe }), NOW)).toBe(false);
  });
  it('una sola vez', () => {
    expect(retentionOfferEligible(facts([april], { retentionAcceptedAt: NOW }), NOW)).toBe(false);
  });
  it('no con la promo de lanzamiento vigente', () => {
    const launch = paid('2027-01-15T00:00:00Z', '2027-02-15T00:00:00Z', 'lanzamiento-2027');
    expect(retentionOfferEligible(facts([launch, april]), NOW)).toBe(false);
  });
});

describe('bestDiscountFor con retención', () => {
  const accepted = { retentionAcceptedAt: NOW };
  it('aplica al período siguiente tras aceptarla', () => {
    expect(bestDiscountFor(facts([april], accepted), d('2027-04-15T00:00:00Z'), NOW)).toEqual({
      code: RETENTION_PROMO.code,
      percentOff: 20,
    });
  });
  it('dura 3 meses desde el primer período con la promo', () => {
    const first = paid('2027-04-15T00:00:00Z', '2027-05-15T00:00:00Z', RETENTION_PROMO.code);
    const f = facts([april, first], accepted);
    expect(bestDiscountFor(f, d('2027-06-15T00:00:00Z'), NOW)).not.toBeNull();
    expect(bestDiscountFor(f, d('2027-07-15T00:00:00Z'), NOW)).toBeNull();
  });
  it('sin aceptarla no hay descuento', () => {
    expect(bestDiscountFor(facts([april]), d('2027-04-15T00:00:00Z'), NOW)).toBeNull();
  });
});
