import { beforeEach, describe, expect, it, vi } from 'vitest';
import { startTrial } from '@luma/shared';

vi.mock('../../models/Subscription.js', () => ({
  Subscription: { find: vi.fn(), updateOne: vi.fn().mockResolvedValue({}) },
}));
vi.mock('../../models/User.js', () => ({ User: { findOne: vi.fn() } }));
vi.mock('../../models/Notification.js', () => ({ Notification: { create: vi.fn() } }));
vi.mock('../../services/email.service.js', () => ({
  EmailService: { sendTrialExtended: vi.fn().mockResolvedValue(true) },
}));
vi.mock('../../services/subscription.service.js', () => ({ loadFacts: vi.fn() }));

const { Subscription } = await import('../../models/Subscription.js');
const { User } = await import('../../models/User.js');
const { Notification } = await import('../../models/Notification.js');
const { EmailService } = await import('../../services/email.service.js');
const { loadFacts } = await import('../../services/subscription.service.js');
const service = await import('../../services/trial-extension.service.js');

const DAY = 24 * 60 * 60 * 1000;
const now = new Date('2026-12-17T12:00:00Z');
const ana = { _id: 'user-1', email: 'ana@obra.test', name: 'Ana', account_status: 'active', enabled: true };

function userIs(user: unknown) {
  vi.mocked(User.findOne).mockReturnValue({ select: () => Promise.resolve(user) } as never);
}
function subscriptionsAre(orgs: string[]) {
  vi.mocked(Subscription.find).mockReturnValue({
    select: () => Promise.resolve(orgs.map((organization) => ({ organization }))),
  } as never);
}

beforeEach(() => {
  vi.clearAllMocks();
  userIs(ana);
  subscriptionsAre(['org-1']);
  vi.mocked(loadFacts).mockResolvedValue({
    ...startTrial(new Date('2026-10-01T12:00:00Z')),
    periods: [],
  });
});

describe('previewTrialExtension', () => {
  it('una prueba vencida se extiende desde hoy', async () => {
    const preview = await service.previewTrialExtension(' Ana@Obra.test ', 15, now);
    expect(User.findOne).toHaveBeenCalledWith({ email: 'ana@obra.test' });
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;
    expect(preview.plan).toMatchObject({ organizationId: 'org-1', days: 15, wasExpired: true });
    expect(preview.plan.trialEndsAt.getTime()).toBe(now.getTime() + 15 * DAY);
  });

  it('no toca nada: sólo lee', async () => {
    await service.previewTrialExtension('ana@obra.test', 15, now);
    expect(Subscription.updateOne).not.toHaveBeenCalled();
    expect(Notification.create).not.toHaveBeenCalled();
    expect(EmailService.sendTrialExtended).not.toHaveBeenCalled();
  });

  it.each([
    ['user_not_found', () => userIs(null)],
    ['inactive_account', () => userIs({ ...ana, account_status: 'inactive', enabled: false })],
    ['no_subscription', () => subscriptionsAre([])],
    ['several_subscriptions', () => subscriptionsAre(['org-1', 'org-2'])],
  ])('%s', async (reason, arrange) => {
    arrange();
    expect(await service.previewTrialExtension('ana@obra.test', 15, now)).toEqual({ ok: false, reason });
  });

  it('respeta la regla de shared (días fuera de rango)', async () => {
    expect(await service.previewTrialExtension('ana@obra.test', 30, now)).toEqual({
      ok: false,
      reason: 'invalid_days',
    });
  });
});

describe('applyTrialExtension', () => {
  async function plan() {
    const preview = await service.previewTrialExtension('ana@obra.test', 20, now);
    if (!preview.ok) throw new Error(preview.reason);
    return preview.plan;
  }

  it('guarda la fecha, rearma los recordatorios, avisa en la campana y por correo', async () => {
    const p = await plan();
    const result = await service.applyTrialExtension(p);

    expect(Subscription.updateOne).toHaveBeenCalledWith(
      { organization: 'org-1' },
      {
        $set: { trialEndsAt: p.trialEndsAt, trialEndedEarlyAt: null },
        $pull: { remindersSent: { $in: ['trial-7', 'trial-3', 'trial-1'] } },
      },
    );
    expect(Notification.create).toHaveBeenCalledWith(
      expect.objectContaining({ user: 'user-1', type: 'trial_extended', subjectName: '20' }),
    );
    expect(EmailService.sendTrialExtended).toHaveBeenCalledWith('ana@obra.test', 'Ana', 20, p.trialEndsAt, true);
    expect(result).toMatchObject({ emailSent: true, notified: true });
  });

  it('usa el correo que se le pase en lugar del de siempre', async () => {
    const custom = vi.fn().mockResolvedValue(true);
    const p = await plan();
    const result = await service.applyTrialExtension(p, custom);
    expect(custom).toHaveBeenCalledWith(p);
    expect(EmailService.sendTrialExtended).not.toHaveBeenCalled();
    expect(result).toMatchObject({ emailSent: true, notified: true });
  });

  it('si el aviso falla, la extensión igual queda y el correo igual sale', async () => {
    vi.mocked(Notification.create).mockRejectedValueOnce(new Error('boom'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const result = await service.applyTrialExtension(await plan());
    expect(Subscription.updateOne).toHaveBeenCalled();
    expect(EmailService.sendTrialExtended).toHaveBeenCalled();
    expect(result).toMatchObject({ emailSent: true, notified: false });
  });
});
