import { describe, expect, it } from 'vitest';
import {
  PLAN,
  activeProjectsAt,
  billableWindows,
  addMonths,
  canCreateProject,
  dueReminder,
  extendTrial,
  TRIAL_REMINDER_KEYS,
  isPlausibleRate,
  nextPeriodStart,
  quoteCharge,
  startTrial,
  subscriptionState,
  usdToBolivares,
  type BillableProject,
  type SubscriptionFacts,
} from './index';

const d = (iso: string) => new Date(iso);

function trialFacts(startIso: string, extra: Partial<SubscriptionFacts> = {}): SubscriptionFacts {
  const { trialStartedAt, trialEndsAt } = startTrial(d(startIso));
  return { trialStartedAt, trialEndsAt, periods: [], stripe: null, ...extra };
}

function project(id: string, createdIso: string, archivedIso?: string): BillableProject {
  return { id, createdAt: d(createdIso), archivedAt: archivedIso ? d(archivedIso) : null };
}

describe('addMonths', () => {
  it('suma un mes de calendario', () => {
    expect(addMonths(d('2026-03-15T10:00:00Z'), 1).toISOString()).toBe('2026-04-15T10:00:00.000Z');
  });

  it('el 31 de enero cae en el último día de febrero, no en marzo', () => {
    expect(addMonths(d('2026-01-31T00:00:00Z'), 1).toISOString()).toBe('2026-02-28T00:00:00.000Z');
    expect(addMonths(d('2028-01-31T00:00:00Z'), 1).toISOString()).toBe('2028-02-29T00:00:00.000Z');
  });

  it('cruza el año', () => {
    expect(addMonths(d('2026-12-10T00:00:00Z'), 1).toISOString()).toBe('2027-01-10T00:00:00.000Z');
  });
});

describe('subscriptionState', () => {
  it('sin prueba ni pagos: sin_iniciar, y puede escribir (su primera obra le arranca la prueba)', () => {
    const state = subscriptionState(
      { trialStartedAt: null, trialEndsAt: null, periods: [] },
      d('2026-10-01T00:00:00Z'),
    );
    expect(state.status).toBe('sin_iniciar');
    expect(state.canWrite).toBe(true);
  });

  it('dentro de los 30 días: prueba, con los días que quedan', () => {
    const state = subscriptionState(trialFacts('2026-10-01T00:00:00Z'), d('2026-10-21T00:00:00Z'));
    expect(state.status).toBe('prueba');
    expect(state.trialDaysLeft).toBe(10);
    expect(state.canWrite).toBe(true);
  });

  it('pasada la prueba sin pagar: vencida y sólo lectura', () => {
    const state = subscriptionState(trialFacts('2026-10-01T00:00:00Z'), d('2026-11-01T00:00:00Z'));
    expect(state.status).toBe('vencida');
    expect(state.canWrite).toBe(false);
  });

  it('pagar por adelantado no corta la prueba: sigue en prueba y el acceso llega hasta el fin del período pago', () => {
    const facts = trialFacts('2026-10-01T00:00:00Z', {
      periods: [
        {
          start: d('2026-10-31T00:00:00Z'),
          end: d('2026-11-30T00:00:00Z'),
          status: 'aprobado',
          submittedAt: d('2026-10-20T00:00:00Z'),
        },
      ],
    });
    const during = subscriptionState(facts, d('2026-10-25T00:00:00Z'));
    expect(during.status).toBe('prueba');
    expect(during.accessUntil?.toISOString()).toBe('2026-11-30T00:00:00.000Z');

    expect(subscriptionState(facts, d('2026-11-10T00:00:00Z')).status).toBe('activa');
  });

  it('un pago anticipado arranca cuando termina la prueba, no hoy (regla 3)', () => {
    const facts = trialFacts('2026-10-01T00:00:00Z');
    expect(nextPeriodStart(facts, d('2026-10-20T00:00:00Z')).toISOString()).toBe(
      '2026-10-31T00:00:00.000Z',
    );
  });

  it('cortar la prueba para crear la cuarta obra termina la prueba ese día (regla 4)', () => {
    const facts = trialFacts('2026-10-01T00:00:00Z', {
      trialEndedEarlyAt: d('2026-10-10T00:00:00Z'),
    });
    expect(subscriptionState(facts, d('2026-10-12T00:00:00Z')).status).toBe('vencida');
    expect(nextPeriodStart(facts, d('2026-10-10T00:00:00Z')).toISOString()).toBe(
      '2026-10-10T00:00:00.000Z',
    );
  });

  it('un pago en Bs pendiente da 72 horas de acceso completo', () => {
    const facts = trialFacts('2026-09-01T00:00:00Z', {
      periods: [
        {
          start: d('2026-10-01T00:00:00Z'),
          end: d('2026-11-01T00:00:00Z'),
          status: 'pendiente',
          submittedAt: d('2026-10-02T12:00:00Z'),
        },
      ],
    });
    const inGrace = subscriptionState(facts, d('2026-10-04T12:00:00Z'));
    expect(inGrace.status).toBe('en_revision');
    expect(inGrace.canWrite).toBe(true);

    expect(subscriptionState(facts, d('2026-10-05T12:00:01Z')).status).toBe('vencida');
  });

  it('un pago rechazado no cubre nada', () => {
    const facts = trialFacts('2026-09-01T00:00:00Z', {
      periods: [
        {
          start: d('2026-10-01T00:00:00Z'),
          end: d('2026-11-01T00:00:00Z'),
          status: 'rechazado',
          submittedAt: d('2026-10-01T00:00:00Z'),
        },
      ],
    });
    expect(subscriptionState(facts, d('2026-10-10T00:00:00Z')).status).toBe('vencida');
  });

  it('Stripe activo cubre su período', () => {
    const facts = trialFacts('2026-09-01T00:00:00Z', {
      stripe: {
        status: 'active',
        currentPeriodStart: d('2026-10-01T00:00:00Z'),
        currentPeriodEnd: d('2026-11-01T00:00:00Z'),
      },
    });
    expect(subscriptionState(facts, d('2026-10-15T00:00:00Z')).status).toBe('activa');
  });

  it('Stripe en past_due tiene la misma gracia de 72 horas', () => {
    const facts = trialFacts('2026-09-01T00:00:00Z', {
      stripe: {
        status: 'past_due',
        currentPeriodStart: d('2026-10-01T00:00:00Z'),
        currentPeriodEnd: d('2026-11-01T00:00:00Z'),
      },
    });
    expect(subscriptionState(facts, d('2026-10-02T00:00:00Z')).status).toBe('pago_fallido');
    expect(subscriptionState(facts, d('2026-10-05T00:00:00Z')).status).toBe('vencida');
  });

  it('Stripe trialing durante nuestra prueba sigue siendo prueba', () => {
    const facts = trialFacts('2026-10-01T00:00:00Z', {
      stripe: {
        status: 'trialing',
        currentPeriodStart: d('2026-10-05T00:00:00Z'),
        currentPeriodEnd: d('2026-10-31T00:00:00Z'),
      },
    });
    expect(subscriptionState(facts, d('2026-10-10T00:00:00Z')).status).toBe('prueba');
  });

  it('el plan ilimitado escribe siempre, aunque la prueba haya vencido', () => {
    const facts = trialFacts('2026-08-01T00:00:00Z', { unlimited: true });
    const state = subscriptionState(facts, d('2026-12-01T00:00:00Z'));
    expect(state).toEqual({
      status: 'ilimitado',
      canWrite: true,
      accessUntil: null,
      trialDaysLeft: null,
    });
  });
});

describe('canCreateProject', () => {
  const now = d('2026-10-10T00:00:00Z');

  it('la primera obra de un invitado le arranca la prueba', () => {
    const state = subscriptionState({ trialStartedAt: null, trialEndsAt: null, periods: [] }, now);
    expect(canCreateProject(state, 0)).toEqual({ allowed: true, startsTrial: true, isExtra: false });
  });

  it('en prueba, hasta 3 sí; la cuarta pide activar el plan', () => {
    const state = subscriptionState(trialFacts('2026-10-01T00:00:00Z'), now);
    expect(canCreateProject(state, 2)).toMatchObject({ allowed: true, isExtra: false });
    expect(canCreateProject(state, 3)).toEqual({ allowed: false, code: 'PAID_PLAN_REQUIRED' });
  });

  it('con plan, la cuarta se puede y es extra', () => {
    const state = subscriptionState(
      trialFacts('2026-08-01T00:00:00Z', {
        periods: [
          {
            start: d('2026-10-01T00:00:00Z'),
            end: d('2026-11-01T00:00:00Z'),
            status: 'aprobado',
            submittedAt: d('2026-10-01T00:00:00Z'),
          },
        ],
      }),
      now,
    );
    expect(canCreateProject(state, 3)).toEqual({ allowed: true, startsTrial: false, isExtra: true });
  });

  it('vencida no crea nada', () => {
    const state = subscriptionState(trialFacts('2026-08-01T00:00:00Z'), now);
    expect(canCreateProject(state, 0)).toEqual({ allowed: false, code: 'SUBSCRIPTION_REQUIRED' });
  });

  it('ilimitado crea todas las obras y ninguna es extra', () => {
    const state = subscriptionState(trialFacts('2026-08-01T00:00:00Z', { unlimited: true }), now);
    expect(canCreateProject(state, 40)).toEqual({ allowed: true, startsTrial: false, isExtra: false });
  });
});

describe('quoteCharge', () => {
  const start = d('2026-11-01T00:00:00Z');

  it('con 3 obras o menos, sólo el plan base', () => {
    const quote = quoteCharge({
      periodStart: start,
      projects: [project('a', '2026-01-01T00:00:00Z'), project('b', '2026-01-02T00:00:00Z')],
    });
    expect(quote.totalUsd).toBe(PLAN.basePriceUsd);
    expect(quote.periodEnd).toBe('2026-12-01T00:00:00.000Z');
  });

  it('5 obras activas: $39 + 2 × $8 = $55', () => {
    const projects = ['a', 'b', 'c', 'd', 'e'].map((id, i) =>
      project(id, `2026-01-0${i + 1}T00:00:00Z`),
    );
    const quote = quoteCharge({ periodStart: start, projects });
    expect(quote.lines).toContainEqual({ kind: 'extra', quantity: 2, unitUsd: 8, amountUsd: 16 });
    expect(quote.totalUsd).toBe(55);
  });

  it('las archivadas no cuentan para el período que arranca', () => {
    const projects = [
      project('a', '2026-01-01T00:00:00Z'),
      project('b', '2026-01-02T00:00:00Z'),
      project('c', '2026-01-03T00:00:00Z'),
      project('d', '2026-01-04T00:00:00Z', '2026-10-15T00:00:00Z'),
    ];
    expect(quoteCharge({ periodStart: start, projects }).totalUsd).toBe(39);
  });

  it('una extra creada a mitad del período anterior se prorratea por los días que le quedaban', () => {
    // Período anterior: 1 al 31 de octubre (31 días). La cuarta se crea el 16:
    // le quedan 16 días → 8 × 16/31 = 4,13.
    const previousPeriod = { start: d('2026-10-01T00:00:00Z'), end: d('2026-11-01T00:00:00Z') };
    const projects = [
      project('a', '2026-01-01T00:00:00Z'),
      project('b', '2026-01-02T00:00:00Z'),
      project('c', '2026-01-03T00:00:00Z'),
      project('d', '2026-10-16T00:00:00Z'),
    ];
    const quote = quoteCharge({ periodStart: start, projects, previousPeriod });

    expect(quote.lines).toContainEqual({
      kind: 'prorrateo',
      quantity: 1,
      unitUsd: 8,
      amountUsd: 4.13,
      projectId: 'd',
      days: 16,
    });
    // Base + la extra del mes nuevo por adelantado + el prorrateo.
    expect(quote.totalUsd).toBeCloseTo(51.13, 2);
  });

  it('archivar no devuelve días: una extra creada y archivada en el mismo período igual paga su prorrateo', () => {
    const previousPeriod = { start: d('2026-10-01T00:00:00Z'), end: d('2026-11-01T00:00:00Z') };
    const projects = [
      project('a', '2026-01-01T00:00:00Z'),
      project('b', '2026-01-02T00:00:00Z'),
      project('c', '2026-01-03T00:00:00Z'),
      project('d', '2026-10-16T00:00:00Z', '2026-10-20T00:00:00Z'),
    ];
    const quote = quoteCharge({ periodStart: start, projects, previousPeriod });
    expect(quote.lines.map((l) => l.kind)).toEqual(['base', 'prorrateo']);
  });

  it('una obra creada a mitad de período dentro de las 3 incluidas no paga nada', () => {
    const previousPeriod = { start: d('2026-10-01T00:00:00Z'), end: d('2026-11-01T00:00:00Z') };
    const projects = [project('a', '2026-01-01T00:00:00Z'), project('b', '2026-10-16T00:00:00Z')];
    expect(quoteCharge({ periodStart: start, projects, previousPeriod }).totalUsd).toBe(39);
  });

  it('al salir de la prueba arrancan juntos plan y extra, mes completo y sin prorrateo (regla 4)', () => {
    const activation = d('2026-10-10T00:00:00Z');
    const projects = [
      project('a', '2026-10-01T00:00:00Z'),
      project('b', '2026-10-02T00:00:00Z'),
      project('c', '2026-10-03T00:00:00Z'),
      // La cuarta, que se crea en el mismo instante en que arranca el plan.
      project('d', '2026-10-10T00:00:00Z'),
    ];
    const quote = quoteCharge({ periodStart: activation, projects, previousPeriod: null });
    expect(quote.totalUsd).toBe(47);
    expect(quote.lines.some((l) => l.kind === 'prorrateo')).toBe(false);
  });
});

describe('quoteCharge: extras pagadas por adelantado', () => {
  const previousPeriod = { start: d('2026-10-10T00:00:00Z'), end: d('2026-11-10T00:00:00Z') };
  const start = previousPeriod.end;
  const three = [
    project('a', '2026-10-01T00:00:00Z'),
    project('b', '2026-10-02T00:00:00Z'),
    project('c', '2026-10-03T00:00:00Z'),
  ];

  it('la cuarta pagada al activar el plan desde la prueba no se cobra de nuevo como prorrateo', () => {
    // Activó el plan el 10 pagando base + 1 extra; creó la cuarta el 10 a la tarde.
    const projects = [...three, project('d', '2026-10-10T15:00:00Z')];
    const quote = quoteCharge({
      periodStart: start,
      projects,
      previousPeriod: { ...previousPeriod, prepaidExtras: 1 },
    });
    expect(quote.lines.map((l) => l.kind)).toEqual(['base', 'extra']);
    expect(quote.totalUsd).toBe(47);
  });

  it('la quinta, más allá de lo pagado, sí se prorratea', () => {
    const projects = [
      ...three,
      project('d', '2026-10-10T15:00:00Z'),
      project('e', '2026-10-25T00:00:00Z'),
    ];
    const quote = quoteCharge({
      periodStart: start,
      projects,
      previousPeriod: { ...previousPeriod, prepaidExtras: 1 },
    });
    expect(quote.lines.filter((l) => l.kind === 'prorrateo').map((l) => l.projectId)).toEqual([
      'e',
    ]);
  });

  it('archivar una extra y crear otra en el mismo período no cobra de más: el lugar ya estaba pago', () => {
    const projects = [
      ...three,
      project('d', '2026-09-01T00:00:00Z', '2026-10-20T00:00:00Z'),
      project('e', '2026-10-25T00:00:00Z'),
    ];
    // Al arrancar el período había 4 activas: 1 extra pagada por adelantado.
    const quote = quoteCharge({ periodStart: start, projects, previousPeriod });
    expect(quote.lines.some((l) => l.kind === 'prorrateo')).toBe(false);
  });
});

describe('activeProjectsAt', () => {
  it('cuenta las creadas hasta ese momento y no archivadas todavía', () => {
    const projects = [
      project('a', '2026-01-01T00:00:00Z'),
      project('b', '2026-05-01T00:00:00Z', '2026-06-01T00:00:00Z'),
      project('c', '2026-07-01T00:00:00Z'),
    ];
    expect(activeProjectsAt(projects, d('2026-05-15T00:00:00Z'))).toBe(2);
    expect(activeProjectsAt(projects, d('2026-06-15T00:00:00Z'))).toBe(1);
  });
});

describe('bolívares', () => {
  it('convierte y redondea una sola vez, al final', () => {
    expect(usdToBolivares(39, 36.12345678)).toBe(1408.81);
  });

  it('rechaza tasas absurdas o con saltos de más del 20%', () => {
    expect(isPlausibleRate(0, null)).toBe(false);
    expect(isPlausibleRate(Number.NaN, 36)).toBe(false);
    expect(isPlausibleRate(37, null)).toBe(true);
    expect(isPlausibleRate(40, 36)).toBe(true);
    expect(isPlausibleRate(45, 36)).toBe(false);
  });
});

describe('dueReminder', () => {
  const start = '2026-10-01T00:00:00Z'; // la prueba termina el 31/10

  it('el plan ilimitado no recibe recordatorios', () => {
    const facts = trialFacts(start, { unlimited: true });
    expect(dueReminder(facts, d('2026-10-24T12:00:00Z'), [])).toBeNull();
    expect(dueReminder(facts, d('2026-12-01T00:00:00Z'), [])).toBeNull();
  });

  it('a 7 días del fin avisa una vez', () => {
    const facts = trialFacts(start);
    const now = d('2026-10-24T12:00:00Z'); // quedan 7 días
    expect(dueReminder(facts, now, [])).toMatchObject({ kind: 'trial_ending', key: 'trial-7', daysLeft: 7 });
    expect(dueReminder(facts, now, ['trial-7'])).toBeNull();
  });

  it('con más de 7 días no avisa', () => {
    expect(dueReminder(trialFacts(start), d('2026-10-20T00:00:00Z'), [])).toBeNull();
  });

  it('si la tarea no corrió unos días, manda el que toca hoy, no los atrasados', () => {
    // Quedan 2 días: corresponde el de 3, aunque el de 7 nunca salió.
    expect(dueReminder(trialFacts(start), d('2026-10-29T00:00:00Z'), [])?.key).toBe('trial-3');
  });

  it('el último día avisa el de 1', () => {
    expect(dueReminder(trialFacts(start), d('2026-10-30T12:00:00Z'), ['trial-7', 'trial-3'])?.key).toBe(
      'trial-1',
    );
  });

  it('no molesta a quien ya dejó pago lo que sigue', () => {
    const paidAhead = trialFacts(start, {
      periods: [
        {
          start: d('2026-10-31T00:00:00Z'),
          end: d('2026-11-30T00:00:00Z'),
          status: 'aprobado',
          submittedAt: d('2026-10-20T00:00:00Z'),
        },
      ],
    });
    expect(dueReminder(paidAhead, d('2026-10-29T00:00:00Z'), [])).toBeNull();

    const withCard = trialFacts(start, {
      stripe: {
        status: 'trialing',
        currentPeriodStart: d('2026-10-20T00:00:00Z'),
        currentPeriodEnd: d('2026-10-31T00:00:00Z'),
      },
    });
    expect(dueReminder(withCard, d('2026-10-29T00:00:00Z'), [])).toBeNull();
  });

  it('vencida: avisa una vez, con la fecha en la clave', () => {
    const facts = trialFacts(start);
    const now = d('2026-11-02T00:00:00Z');
    expect(dueReminder(facts, now, ['trial-1'])).toMatchObject({
      kind: 'expired',
      key: 'expired-2026-10-31',
    });
    expect(dueReminder(facts, now, ['expired-2026-10-31'])).toBeNull();
  });

  it('si vuelve a vencer después de pagar, avisa de nuevo', () => {
    const facts = trialFacts(start, {
      periods: [
        {
          start: d('2026-10-31T00:00:00Z'),
          end: d('2026-11-30T00:00:00Z'),
          status: 'aprobado',
          submittedAt: d('2026-10-30T00:00:00Z'),
        },
      ],
    });
    expect(dueReminder(facts, d('2026-12-02T00:00:00Z'), ['expired-2026-10-31'])?.key).toBe(
      'expired-2026-11-30',
    );
  });

  it('activa o sin iniciar: nada', () => {
    expect(dueReminder({ trialStartedAt: null, trialEndsAt: null, periods: [] }, d('2026-10-01T00:00:00Z'), [])).toBeNull();
  });

  // El plan vence el 30/11 a las 19:00 de Caracas. La tarea corre a las 9:00.
  const paidEnd = '2026-11-30T23:00:00Z';
  const paid = trialFacts('2026-01-01T00:00:00Z', {
    periods: [
      {
        start: d('2026-10-01T00:00:00Z'),
        end: d(paidEnd),
        status: 'aprobado',
        submittedAt: d('2026-10-01T00:00:00Z'),
      },
    ],
  });

  it('a un plan pago le avisa dos días antes, una vez', () => {
    const now = d('2026-11-28T13:00:00Z');
    expect(dueReminder(paid, now, [])).toMatchObject({
      kind: 'paid_ending',
      key: 'paid-2-2026-11-30',
      daysLeft: 2,
    });
    expect(dueReminder(paid, now, ['paid-2-2026-11-30'])).toBeNull();
  });

  it('el día de en medio no manda el aviso de dos días atrasado', () => {
    expect(dueReminder(paid, d('2026-11-29T13:00:00Z'), [])).toBeNull();
  });

  it('el mismo día del vencimiento avisa mientras el plan sigue activo', () => {
    expect(dueReminder(paid, d('2026-11-30T13:00:00Z'), ['paid-2-2026-11-30'])).toMatchObject({
      kind: 'paid_ending',
      key: 'paid-0-2026-11-30',
      daysLeft: 0,
    });
  });

  it('con tarjeta que renueva sola no avisa que el plan vence', () => {
    const withCard = trialFacts('2026-01-01T00:00:00Z', {
      periods: paid.periods,
      stripe: {
        status: 'active',
        currentPeriodStart: d('2026-10-30T23:00:00Z'),
        currentPeriodEnd: d(paidEnd),
      },
    });
    expect(dueReminder(withCard, d('2026-11-28T13:00:00Z'), [])).toBeNull();
  });

  it('si el plan pago no se renovó, el aviso de vencida pide reactivarlo', () => {
    expect(dueReminder(paid, d('2026-12-01T13:00:00Z'), ['paid-2-2026-11-30', 'paid-0-2026-11-30'])).toMatchObject({
      kind: 'expired',
      key: 'expired-2026-11-30',
      hadPaidPlan: true,
    });
  });
});

describe('billableWindows: eliminar y restaurar', () => {
  it('una obra común es un solo tramo, con su id', () => {
    expect(
      billableWindows({ id: 'a', createdAt: d('2026-01-01T00:00:00Z') }),
    ).toEqual([{ id: 'a', createdAt: d('2026-01-01T00:00:00Z'), archivedAt: null }]);
  });

  it('en la papelera: el tramo se cierra al eliminar, no desaparece', () => {
    const windows = billableWindows({
      id: 'a',
      createdAt: d('2026-01-01T00:00:00Z'),
      deletedAt: d('2026-10-20T00:00:00Z'),
    });
    expect(windows).toEqual([
      { id: 'a', createdAt: d('2026-01-01T00:00:00Z'), archivedAt: d('2026-10-20T00:00:00Z') },
    ]);
  });

  it('restaurada: dos tramos, el segundo nace al restaurar', () => {
    const windows = billableWindows({
      id: 'a',
      createdAt: d('2026-01-01T00:00:00Z'),
      trashedPeriods: [{ from: d('2026-10-20T00:00:00Z'), to: d('2026-10-25T00:00:00Z') }],
    });
    expect(windows).toEqual([
      { id: 'a', createdAt: d('2026-01-01T00:00:00Z'), archivedAt: d('2026-10-20T00:00:00Z') },
      { id: 'a#2', createdAt: d('2026-10-25T00:00:00Z'), archivedAt: null },
    ]);
  });

  it('eliminada estando archivada: no inventa un tramo activo después del archivado', () => {
    const windows = billableWindows({
      id: 'a',
      createdAt: d('2026-01-01T00:00:00Z'),
      archivedAt: d('2026-09-01T00:00:00Z'),
      trashedPeriods: [{ from: d('2026-10-20T00:00:00Z'), to: d('2026-10-25T00:00:00Z') }],
    });
    expect(windows).toHaveLength(1);
    expect(windows[0]!.archivedAt).toEqual(d('2026-09-01T00:00:00Z'));
  });

  it('no cuenta como activa mientras está en la papelera', () => {
    const windows = billableWindows({
      id: 'a',
      createdAt: d('2026-01-01T00:00:00Z'),
      trashedPeriods: [{ from: d('2026-10-20T00:00:00Z'), to: d('2026-10-25T00:00:00Z') }],
    });
    expect(activeProjectsAt(windows, d('2026-10-22T00:00:00Z'))).toBe(0);
    expect(activeProjectsAt(windows, d('2026-10-26T00:00:00Z'))).toBe(1);
  });
});

describe('quoteCharge: eliminar no abre huecos', () => {
  const previousPeriod = { start: d('2026-10-01T00:00:00Z'), end: d('2026-11-01T00:00:00Z') };
  const three = [
    project('a', '2026-01-01T00:00:00Z'),
    project('b', '2026-01-02T00:00:00Z'),
    project('c', '2026-01-03T00:00:00Z'),
  ];

  it('crear la cuarta el día 2 y eliminarla el día 29 igual se prorratea', () => {
    // Antes de este cambio la obra eliminada salía de la lista y no pagaba nada.
    const fourth = billableWindows({
      id: 'd',
      createdAt: d('2026-10-02T00:00:00Z'),
      deletedAt: d('2026-10-29T00:00:00Z'),
    });
    const quote = quoteCharge({ periodStart: previousPeriod.end, projects: [...three, ...fourth], previousPeriod });
    const prorrateo = quote.lines.filter((l) => l.kind === 'prorrateo');
    expect(prorrateo.map((l) => l.projectId)).toEqual(['d']);
    expect(quote.lines.some((l) => l.kind === 'extra')).toBe(false);
  });

  it('eliminar una extra pagada y crear otra en el período no cobra de más', () => {
    const paidFourth = billableWindows({
      id: 'd',
      createdAt: d('2026-09-01T00:00:00Z'),
      deletedAt: d('2026-10-20T00:00:00Z'),
    });
    const fifth = project('e', '2026-10-25T00:00:00Z');
    const quote = quoteCharge({
      periodStart: previousPeriod.end,
      projects: [...three, ...paidFourth, fifth],
      previousPeriod,
    });
    expect(quote.lines.some((l) => l.kind === 'prorrateo')).toBe(false);
  });

  it('restaurar dentro del período en que ya se pagaba esa extra no cobra dos veces', () => {
    // Estaba activa al arrancar el período (lugar pago), se eliminó y volvió.
    const restored = billableWindows({
      id: 'd',
      createdAt: d('2026-08-01T00:00:00Z'),
      trashedPeriods: [{ from: d('2026-10-05T00:00:00Z'), to: d('2026-10-16T00:00:00Z') }],
    });
    const quote = quoteCharge({
      periodStart: previousPeriod.end,
      projects: [...three, ...restored],
      previousPeriod,
    });
    expect(quote.lines.some((l) => l.kind === 'prorrateo')).toBe(false);
  });

  it('restaurar a mitad de período, con 3 activas, se prorratea desde que se restaura', () => {
    // Se eliminó antes de que arrancara el período: el lugar no estaba pago.
    const restored = billableWindows({
      id: 'd',
      createdAt: d('2026-08-01T00:00:00Z'),
      trashedPeriods: [{ from: d('2026-09-20T00:00:00Z'), to: d('2026-10-16T00:00:00Z') }],
    });
    const quote = quoteCharge({
      periodStart: previousPeriod.end,
      projects: [...three, ...restored],
      previousPeriod,
    });
    const line = quote.lines.find((l) => l.kind === 'prorrateo');
    expect(line?.projectId).toBe('d#2');
    // 16 de octubre → 1 de noviembre: 16 días de 31.
    expect(line?.days).toBe(16);
    expect(line?.amountUsd).toBeCloseTo((8 * 16) / 31, 2);
    // Y desde la renovación es una extra completa.
    expect(quote.lines).toContainEqual({ kind: 'extra', quantity: 1, unitUsd: 8, amountUsd: 8 });
  });

  it('restaurar con menos de 3 activas no cuesta nada extra', () => {
    const restored = billableWindows({
      id: 'd',
      createdAt: d('2026-08-01T00:00:00Z'),
      trashedPeriods: [{ from: d('2026-09-20T00:00:00Z'), to: d('2026-10-16T00:00:00Z') }],
    });
    const quote = quoteCharge({
      periodStart: previousPeriod.end,
      projects: [three[0]!, three[1]!, ...restored],
      previousPeriod,
    });
    expect(quote.totalUsd).toBe(PLAN.basePriceUsd);
  });
});

describe('extendTrial', () => {
  const DAY = 24 * 60 * 60 * 1000;

  it('suma los días a lo que queda de la prueba', () => {
    const facts = trialFacts('2026-12-01T12:00:00Z');
    const now = d('2026-12-10T12:00:00Z');
    const result = extendTrial(facts, 15, now);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.wasExpired).toBe(false);
    expect(result.trialEndsAt.getTime()).toBe(facts.trialEndsAt!.getTime() + 15 * DAY);
  });

  it('si ya venció, cuenta desde hoy y la vuelve a dejar en prueba', () => {
    const facts = trialFacts('2026-01-01T12:00:00Z');
    const now = d('2026-12-10T12:00:00Z');
    expect(subscriptionState(facts, now).status).toBe('vencida');
    const result = extendTrial(facts, 20, now);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.wasExpired).toBe(true);
    expect(result.trialEndsAt.getTime()).toBe(now.getTime() + 20 * DAY);
    const after = subscriptionState({ ...facts, trialEndsAt: result.trialEndsAt }, now);
    expect(after.status).toBe('prueba');
    expect(after.trialDaysLeft).toBe(20);
  });

  it('parte del corte anticipado (regla 4), no de la fecha original', () => {
    const facts = trialFacts('2026-01-01T12:00:00Z', { trialEndedEarlyAt: d('2026-01-05T12:00:00Z') });
    const now = d('2026-12-10T12:00:00Z');
    const result = extendTrial(facts, 15, now);
    expect(result.ok && result.previousEnd.toISOString()).toBe('2026-01-05T12:00:00.000Z');
  });

  it.each([14, 21, 15.5, 0, -15])('rechaza %s días', (days) => {
    expect(extendTrial(trialFacts('2026-12-01T12:00:00Z'), days, d('2026-12-10T12:00:00Z'))).toEqual({
      ok: false,
      reason: 'invalid_days',
    });
  });

  it('rechaza a quien nunca empezó la prueba', () => {
    const facts: SubscriptionFacts = { trialStartedAt: null, trialEndsAt: null, periods: [] };
    expect(extendTrial(facts, 15, d('2026-12-10T12:00:00Z'))).toEqual({ ok: false, reason: 'not_started' });
  });

  it('rechaza el plan ilimitado', () => {
    const facts = trialFacts('2026-12-01T12:00:00Z', { unlimited: true });
    expect(extendTrial(facts, 15, d('2026-12-10T12:00:00Z'))).toEqual({ ok: false, reason: 'unlimited' });
  });

  it('rechaza a quien tiene un período pago por delante', () => {
    const facts = trialFacts('2026-12-01T12:00:00Z', {
      periods: [
        {
          start: d('2026-12-31T12:00:00Z'),
          end: d('2027-01-31T12:00:00Z'),
          status: 'aprobado',
          submittedAt: d('2026-12-05T12:00:00Z'),
        },
      ],
    });
    expect(extendTrial(facts, 15, d('2026-12-10T12:00:00Z'))).toEqual({ ok: false, reason: 'paid' });
  });

  it('rechaza a quien tiene la tarjeta activa', () => {
    const facts = trialFacts('2026-12-01T12:00:00Z', {
      stripe: {
        status: 'trialing',
        currentPeriodStart: d('2026-12-01T12:00:00Z'),
        currentPeriodEnd: d('2026-12-31T12:00:00Z'),
      },
    });
    expect(extendTrial(facts, 15, d('2026-12-10T12:00:00Z'))).toEqual({ ok: false, reason: 'paid' });
  });

  it('las claves de recordatorio coinciden con las que manda dueReminder', () => {
    expect(TRIAL_REMINDER_KEYS).toEqual(['trial-7', 'trial-3', 'trial-1']);
  });
});
