import { describe, expect, it } from 'vitest';
import { SESSION_DURATION_MS, sessionCapExceeded } from './session-cap';

describe('tope de sesión', () => {
  it('antes de 30 días la sesión sigue abierta', () => {
    expect(sessionCapExceeded('1000', 1000 + SESSION_DURATION_MS - 1)).toBe(false);
  });

  it('a los 30 días hay que volver a entrar', () => {
    expect(sessionCapExceeded('1000', 1000 + SESSION_DURATION_MS)).toBe(true);
  });

  it('un inicio ilegible no restaura la sesión', () => {
    expect(sessionCapExceeded('ayer')).toBe(true);
  });
});
