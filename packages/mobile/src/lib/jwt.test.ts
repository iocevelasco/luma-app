import { describe, expect, it } from 'vitest';
import { isAccessExpired } from './jwt';

function tokenWithExp(exp: number): string {
  const payload = btoa(JSON.stringify({ exp })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `hdr.${payload}.sig`;
}

describe('vencimiento del access token', () => {
  it('un token con exp futuro sigue vigente', () => {
    expect(isAccessExpired(tokenWithExp(2_000), 1_000_000)).toBe(false);
  });

  it('al llegar el exp ya hay que renovar', () => {
    expect(isAccessExpired(tokenWithExp(1_000), 1_000_000)).toBe(true);
  });

  it('un token que no se puede leer se trata como vencido', () => {
    expect(isAccessExpired('no-es-un-jwt')).toBe(true);
  });
});
