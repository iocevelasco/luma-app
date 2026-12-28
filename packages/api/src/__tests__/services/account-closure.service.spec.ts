import { beforeEach, describe, expect, it, vi } from 'vitest';
import bcrypt from 'bcryptjs';

const m = vi.hoisted(() => ({
  user: null as Record<string, unknown> | null,
  projects: [] as { _id: string }[],
  subscription: null as Record<string, unknown> | null,
  userUpdate: vi.fn(async () => ({})),
  moveToTrash: vi.fn(async () => ({})),
  cancelStripe: vi.fn(async () => {}),
  sendAccountClosed: vi.fn(async () => true),
}));

vi.mock('../../models/User.js', () => ({
  User: {
    findById: () => ({ select: async () => m.user }),
    updateOne: m.userUpdate,
  },
}));
vi.mock('../../models/Project.js', () => ({
  Project: { find: async () => m.projects, countDocuments: async () => m.projects.length },
}));
vi.mock('../../models/OrganizationMember.js', () => ({
  OrganizationMember: { findOne: () => ({ select: async () => ({ organization: 'org1' }) }) },
}));
vi.mock('../../models/Subscription.js', () => ({
  Subscription: { findOne: async () => m.subscription, findOneAndUpdate: vi.fn() },
}));
vi.mock('../../services/project-deletion.service.js', () => ({
  moveToTrash: m.moveToTrash,
  restoreFromTrash: vi.fn(),
}));
vi.mock('../../services/stripe.service.js', () => ({ cancelStripeBilling: m.cancelStripe }));
vi.mock('../../services/subscription.service.js', () => ({ loadFacts: vi.fn() }));
vi.mock('../../services/google-identity.service.js', () => ({ verifyGoogleCredential: vi.fn() }));
vi.mock('../../services/email.service.js', () => ({
  EmailService: { sendAccountClosed: m.sendAccountClosed },
}));

const { closeAccount, isReactivable } = await import('../../services/account-closure.service.js');

const NOW = new Date('2027-04-10T12:00:00Z');
const DAY = 86_400_000;

describe('isReactivable', () => {
  const base = { _id: 'u1', account_status: 'inactive', deactivated_by: 'u1' };
  it('baja propia dentro de los 90 días', () => {
    expect(isReactivable({ ...base, deactivated_at: new Date(NOW.getTime() - 10 * DAY) } as never, NOW)).toBe(true);
  });
  it('no pasados los 90 días', () => {
    expect(isReactivable({ ...base, deactivated_at: new Date(NOW.getTime() - 91 * DAY) } as never, NOW)).toBe(false);
  });
  it('no si la dio de baja un admin', () => {
    expect(
      isReactivable({ ...base, deactivated_by: 'admin', deactivated_at: NOW } as never, NOW),
    ).toBe(false);
  });
});

describe('closeAccount', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    m.user = {
      _id: 'u1',
      email: 'ana@ejemplo.com',
      name: 'Ana',
      role: 'user',
      account_status: 'active',
      password: await bcrypt.hash('secreta', 4),
    };
    m.projects = [{ _id: 'p1' }, { _id: 'p2' }];
    m.subscription = { stripeSubscriptionId: 'sub_1' };
  });

  it('con la contraseña mal no toca nada', async () => {
    await expect(closeAccount('u1', { password: 'otra', confirmed: true }, NOW)).rejects.toMatchObject({
      code: 'WRONG_PASSWORD',
    });
    expect(m.moveToTrash).not.toHaveBeenCalled();
    expect(m.userUpdate).not.toHaveBeenCalled();
  });

  it('cancela la tarjeta, manda las obras a la papelera y da de baja', async () => {
    await closeAccount('u1', { password: 'secreta', reason: 'tooExpensive', confirmed: true }, NOW);
    expect(m.cancelStripe).toHaveBeenCalledOnce();
    expect(m.moveToTrash).toHaveBeenCalledTimes(2);
    expect(m.moveToTrash).toHaveBeenCalledWith(m.projects[0], 'u1', NOW);
    const [, update] = m.userUpdate.mock.calls[0] as unknown as [unknown, Record<string, Record<string, unknown>>];
    expect(update.$set).toMatchObject({ account_status: 'inactive', enabled: false, deactivated_at: NOW });
    expect(update.$inc).toEqual({ tokenVersion: 1 });
    expect(m.sendAccountClosed).toHaveBeenCalledOnce();
  });

  it('un admin no se da de baja desde acá', async () => {
    m.user = { ...m.user, role: 'admin' };
    await expect(closeAccount('u1', { password: 'secreta', confirmed: true }, NOW)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });
});
