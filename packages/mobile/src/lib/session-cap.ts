/** El mismo tope duro que la web: 30 días desde el login. */
export const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

export function sessionCapExceeded(sessionStart: string, now = Date.now()): boolean {
  const start = Number(sessionStart);
  if (!Number.isFinite(start)) return true;
  return now - start >= SESSION_DURATION_MS;
}
