import { describe, expect, it } from 'vitest';
import { CLIENT_ERROR_STACK_MAX_LENGTH, clientErrorReportSchema } from './client-error.js';

const base = {
  kind: 'error',
  message: 'TypeError: x is not a function',
  path: '/app/obras/123',
  version: '0.44.6',
  userAgent: 'Mozilla/5.0 (iPhone)',
};

describe('clientErrorReportSchema', () => {
  it('acepta un reporte mínimo', () => {
    expect(clientErrorReportSchema.parse(base)).toEqual(base);
  });

  it('saca query y hash del path: ahí viajan los tokens', () => {
    const parsed = clientErrorReportSchema.parse({ ...base, path: '/app/activate?token=secreto#x' });
    expect(parsed.path).toBe('/app/activate');
  });

  it('corta el stack en vez de rechazarlo', () => {
    const parsed = clientErrorReportSchema.parse({ ...base, stack: 'a'.repeat(10_000) });
    expect(parsed.stack).toHaveLength(CLIENT_ERROR_STACK_MAX_LENGTH);
  });

  it('rechaza un tipo desconocido', () => {
    expect(clientErrorReportSchema.safeParse({ ...base, kind: 'otro' }).success).toBe(false);
  });
});
