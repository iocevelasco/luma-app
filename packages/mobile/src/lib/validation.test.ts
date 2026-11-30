import { describe, expect, it } from 'vitest';
import { isEmail, registerIssue } from './validation';

const ok = { name: 'Ana', email: 'ana@estudio.com', password: 'secreta123', confirm: 'secreta123' };

describe('validación del alta', () => {
  it('acepta un formulario completo con los Términos', () => {
    expect(registerIssue(ok, true)).toBeNull();
  });

  it('marca el primer problema en orden', () => {
    expect(registerIssue({ ...ok, name: ' a ' }, true)).toBe('name');
    expect(registerIssue({ ...ok, email: 'ana@' }, true)).toBe('email');
    expect(registerIssue({ ...ok, password: 'corta', confirm: 'corta' }, true)).toBe('password');
    expect(registerIssue({ ...ok, confirm: 'otra12345' }, true)).toBe('mismatch');
    expect(registerIssue(ok, false)).toBe('terms');
  });

  it('reconoce un correo', () => {
    expect(isEmail(' ana@estudio.com ')).toBe(true);
    expect(isEmail('ana estudio.com')).toBe(false);
  });
});
