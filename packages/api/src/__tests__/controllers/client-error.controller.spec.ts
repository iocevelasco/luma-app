import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { reportClientError } from '../../controllers/client-error.controller.js';

function mockRes(): Response {
  const res = {} as Response;
  res.status = vi.fn().mockReturnValue(res);
  res.end = vi.fn().mockReturnValue(res);
  return res;
}

const report = {
  kind: 'error',
  message: 'TypeError: x is not a function',
  stack: 'at foo (index.js:1:1)',
  path: '/app/activate?token=secreto',
  version: '0.44.6',
  userAgent: 'Mozilla/5.0 (iPhone)',
};

describe('reportClientError', () => {
  afterEach(() => vi.restoreAllMocks());

  it('escribe una línea client_error sin el query del path y responde 204', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const res = mockRes();

    reportClientError({ body: report } as Request, res);

    expect(res.status).toHaveBeenCalledWith(204);
    const line = JSON.parse(warn.mock.calls[0][0] as string);
    expect(line).toMatchObject({ type: 'client_error', kind: 'error', path: '/app/activate' });
    expect(JSON.stringify(line)).not.toContain('secreto');
  });

  it('rechaza un cuerpo que no es un reporte', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(() => reportClientError({ body: { hola: 1 } } as Request, mockRes())).toThrow(
      /formato esperado/,
    );
  });
});
