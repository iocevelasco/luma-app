import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';

process.env.JWT_SECRET = 'test-secret-key-for-unit-tests-only';
process.env.JWT_ACCESS_TTL = '7d';
process.env.JWT_REFRESH_TTL = '90d';

vi.mock('../../models/User.js', () => ({ User: { findById: vi.fn() } }));
vi.mock('../../services/email.service.js', () => ({ EmailService: {} }));
vi.mock('../../services/organization.service.js', () => ({ createPersonalOrganization: vi.fn() }));
vi.mock('../../services/subscription.service.js', () => ({ startTrialFor: vi.fn() }));
vi.mock('../../services/recaptcha.service.js', () => ({ verifyRecaptchaFromRequest: vi.fn() }));

const { User } = await import('../../models/User.js');
const { JWTService } = await import('../../services/jwt.service.js');
const { refreshToken } = await import('../../controllers/auth.controller.js');

const base = { sub: 'user-1', email: 'ana@estudio.com', roles: ['user' as const] };

function account(tokenVersion?: number) {
  const user = {
    _id: 'user-1',
    email: 'ana@estudio.com',
    name: 'Ana',
    role: 'user',
    enabled: true,
    account_status: 'active',
    email_verified: true,
    tokenVersion,
  };
  vi.mocked(User.findById).mockReturnValue({ select: vi.fn().mockResolvedValue(user) } as never);
}

function mockRes() {
  const res = {} as Response;
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  res.cookie = vi.fn().mockReturnValue(res);
  res.clearCookie = vi.fn().mockReturnValue(res);
  return res;
}

async function refreshWith(token: string) {
  const res = mockRes();
  await refreshToken({ cookies: { refresh_token: token }, get: () => undefined } as never, res);
  return res;
}

async function refreshFromApp(refreshTokenValue: string, clientKey?: string) {
  const res = mockRes();
  await refreshToken(
    {
      body: { refreshToken: refreshTokenValue },
      cookies: {},
      get: (name: string) => (name.toLowerCase() === 'x-luma-client-key' ? clientKey : undefined),
    } as never,
    res,
  );
  return res;
}

describe('refreshToken — una sesión cerrada no se renueva', () => {
  beforeEach(() => vi.clearAllMocks());

  it('con la versión vigente renueva y el token nuevo lleva esa versión', async () => {
    account(2);
    const res = await refreshWith(JWTService.generateRefreshToken({ ...base, tv: 2 }));

    expect(res.status).not.toHaveBeenCalled();
    const { accessToken } = vi.mocked(res.json).mock.calls[0]![0].data;
    expect(JWTService.verifyAccessToken(accessToken).tv).toBe(2);
  });

  it('un refresh de antes de recuperar la contraseña responde 401 y borra la cookie', async () => {
    account(3);
    const res = await refreshWith(JWTService.generateRefreshToken({ ...base, tv: 2 }));

    expect(res.status).toHaveBeenCalledWith(401);
    expect(vi.mocked(res.json).mock.calls[0]![0]).toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(res.clearCookie).toHaveBeenCalled();
    expect(res.cookie).not.toHaveBeenCalled();
  });

  it('un refresh sin `tv` sigue valiendo mientras la cuenta esté en 0: el deploy no cierra sesiones', async () => {
    account(undefined);
    const res = await refreshWith(JWTService.generateRefreshToken(base));

    expect(res.status).not.toHaveBeenCalled();
  });
});

describe('refreshToken — la app manda el refresh en el cuerpo', () => {
  const CLIENT_KEY = 'clave-de-la-app';

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.MOBILE_CLIENT_KEY = CLIENT_KEY;
  });

  it('con la clave de la app renueva sin cookie y devuelve el refresh nuevo', async () => {
    account(0);
    const res = await refreshFromApp(JWTService.generateRefreshToken({ ...base, tv: 0 }), CLIENT_KEY);

    expect(res.status).not.toHaveBeenCalled();
    const data = vi.mocked(res.json).mock.calls[0]![0].data as {
      accessToken: string;
      refreshToken?: string;
    };
    expect(JWTService.verifyAccessToken(data.accessToken).tv).toBe(0);
    expect(data.refreshToken).toEqual(expect.any(String));
    expect(res.cookie).toHaveBeenCalledWith('refresh_token', data.refreshToken, expect.any(Object));
  });

  it('sin la clave de la app el cuerpo no alcanza para renovar', async () => {
    account(0);
    const res = await refreshFromApp(JWTService.generateRefreshToken({ ...base, tv: 0 }));

    expect(res.status).toHaveBeenCalledWith(401);
    expect(vi.mocked(res.json).mock.calls[0]![0]).toMatchObject({ error: 'No refresh token' });
    expect(res.cookie).not.toHaveBeenCalled();
  });
});
