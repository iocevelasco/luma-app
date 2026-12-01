/** Las mismas reglas que `registerCredentialsSchema` de `@luma/shared`. */
export const MIN_NAME = 2;
export const MIN_PASSWORD = 8;
export const MAX_PASSWORD = 128;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmail(value: string): boolean {
  return EMAIL.test(value.trim());
}

export interface RegisterValues {
  name: string;
  email: string;
  password: string;
  confirm: string;
}

export type RegisterIssue = 'name' | 'email' | 'password' | 'mismatch' | 'terms';

/** El primer problema del formulario de alta, o `null` si está listo. */
export function registerIssue(values: RegisterValues, acceptedTerms: boolean): RegisterIssue | null {
  if (values.name.trim().length < MIN_NAME) return 'name';
  if (!isEmail(values.email)) return 'email';
  if (values.password.length < MIN_PASSWORD || values.password.length > MAX_PASSWORD) return 'password';
  if (values.password !== values.confirm) return 'mismatch';
  if (!acceptedTerms) return 'terms';
  return null;
}
