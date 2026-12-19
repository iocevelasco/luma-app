import { describe, expect, it } from 'vitest';
import { DEFAULT_PLAN_CONFIG, type SubscriptionOverview } from '@luma/shared';
import { extraTierRanges, hasLiveCard, nextProjectState, subscriptionNotice } from './subscription';

function overview(patch: Partial<SubscriptionOverview> = {}): SubscriptionOverview {
  return {
    status: 'prueba',
    plan: 'pro',
    offer: {
      config: DEFAULT_PLAN_CONFIG,
      proTodayUsd: 39,
      proWithNextProjectUsd: 47,
      nextProjectUsd: 8,
      unlimitedUsd: 149,
      discount: null,
    },
    canWrite: true,
    accessUntil: null,
    trialEndsAt: null,
    trialDaysLeft: 20,
    activeProjects: 1,
    includedProjects: 3,
    nextCharge: null,
    promo: null,
    paymentOptions: { card: true, bolivares: true, binance: true },
    card: { status: null, manageable: false },
    ...patch,
  };
}

describe('subscriptionNotice', () => {
  it('callado en prueba mientras faltan más de 7 días, y cuando está activa', () => {
    expect(subscriptionNotice(overview({ trialDaysLeft: 8 }))).toBeNull();
    expect(subscriptionNotice(overview({ status: 'activa', trialDaysLeft: null }))).toBeNull();
    expect(subscriptionNotice(undefined)).toBeNull();
  });

  it('avisa la última semana de prueba con los días que quedan', () => {
    expect(subscriptionNotice(overview({ trialDaysLeft: 3 }))).toEqual({
      tone: 'warning',
      key: 'trialEnding',
      count: 3,
    });
  });

  it('en revisión, cobro fallido y vencida tienen cada uno su aviso', () => {
    expect(subscriptionNotice(overview({ status: 'en_revision' }))?.key).toBe('inReview');
    expect(subscriptionNotice(overview({ status: 'pago_fallido' }))?.tone).toBe('warning');
    expect(subscriptionNotice(overview({ status: 'vencida', canWrite: false }))).toEqual({
      tone: 'danger',
      key: 'expired',
    });
  });
});

describe('extraTierRanges', () => {
  it('arma los rangos desde la primera obra extra', () => {
    expect(extraTierRanges(DEFAULT_PLAN_CONFIG)).toEqual([
      { from: 4, to: 10, unitUsd: 8 },
      { from: 11, to: 25, unitUsd: 6 },
      { from: 26, to: null, unitUsd: 4 },
    ]);
  });
});

describe('nextProjectState', () => {
  it('con el plan Ilimitado ninguna obra es extra', () => {
    expect(nextProjectState(overview({ status: 'activa', plan: 'unlimited', activeProjects: 40 }))).toBe('free');
  });

  it('dentro de lo incluido: libre', () => {
    expect(nextProjectState(overview({ activeProjects: 2 }))).toBe('free');
  });

  it('en prueba con 3: la cuarta pide activar el plan', () => {
    expect(nextProjectState(overview({ activeProjects: 3 }))).toBe('trialLimit');
  });

  it('con plan y 3: la cuarta es extra', () => {
    expect(nextProjectState(overview({ status: 'activa', activeProjects: 3 }))).toBe('extra');
  });

  it('vencida: no se crea nada', () => {
    expect(nextProjectState(overview({ status: 'vencida', canWrite: false }))).toBe('expired');
  });

  it('un invitado que nunca creó obras: libre', () => {
    expect(nextProjectState(overview({ status: 'sin_iniciar', activeProjects: 0 }))).toBe('free');
  });

  it('ilimitado no cobra la obra siguiente, aunque pase de 3', () => {
    expect(nextProjectState(overview({ status: 'ilimitado', activeProjects: 12 }))).toBe('free');
  });
});

describe('hasLiveCard', () => {
  it('sólo con una suscripción de Stripe que no esté cancelada', () => {
    expect(hasLiveCard(overview())).toBe(false);
    expect(hasLiveCard(overview({ card: { status: 'active', manageable: true } }))).toBe(true);
    expect(hasLiveCard(overview({ card: { status: 'canceled', manageable: true } }))).toBe(false);
  });
});

describe('subscriptionNotice con promoción', () => {
  const promo = {
    code: 'lanzamiento-2027',
    percentOff: 50,
    months: 12,
    endsAt: '2027-03-01T04:00:00.000Z',
    lastDay: '2027-02-28',
    enrolled: false,
    discountUntil: null,
  };

  it('avisa la promoción cuando no hay nada más urgente', () => {
    expect(subscriptionNotice(overview({ promo }))).toEqual({
      tone: 'info',
      key: 'promo',
      count: 50,
      lastDay: '2027-02-28',
    });
  });

  it('el fin de la prueba gana a la promoción', () => {
    expect(subscriptionNotice(overview({ promo, trialDaysLeft: 2 }))?.key).toBe('trialEnding');
  });

  it('quien ya la tomó no la vuelve a ver', () => {
    expect(subscriptionNotice(overview({ promo: { ...promo, enrolled: true } }))).toBeNull();
  });
});
