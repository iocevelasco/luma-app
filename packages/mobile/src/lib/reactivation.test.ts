import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ Alert: { alert: vi.fn() } }));
vi.mock('../api/auth', () => ({ authApi: { reactivate: vi.fn() } }));

const { ApiError } = await import('./errors');
const { deactivatedDetails } = await import('./reactivation');

describe('deactivatedDetails', () => {
  it('lee el token del error ACCOUNT_DEACTIVATED', () => {
    const error = new ApiError('baja', 403, 'ACCOUNT_DEACTIVATED', {
      reactivationToken: 'tok',
      purgeAt: '2027-07-01T00:00:00.000Z',
    });
    expect(deactivatedDetails(error)?.reactivationToken).toBe('tok');
  });
  it('ignora cualquier otro error', () => {
    expect(deactivatedDetails(new ApiError('x', 403, 'FORBIDDEN'))).toBeNull();
    expect(deactivatedDetails(new Error('x'))).toBeNull();
  });
});
