/**
 * Un error de la API con su `code` estable (`ApiErrorCode` de `@luma/shared`).
 * Las pantallas ramifican por `code`, nunca por el texto.
 */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError;
}

/** El texto a mostrar: gana el del servidor, que sabe cosas que la app no. */
export function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
