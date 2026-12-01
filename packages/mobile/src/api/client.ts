import { copy } from '../copy/es';
import { ApiError } from '../lib/errors';
import { apiUrl, type WebTarget } from '../lib/urls';

/** Con qué se habla con la API: destino y clave de la app. */
export interface ApiContext {
  target: WebTarget;
  clientKey: string;
}

interface Envelope<T> {
  success?: boolean;
  data?: T;
  error?: string;
  code?: string;
  details?: unknown;
}

/**
 * Un pedido a la API que desempaqueta el sobre `{ success, data }`. Toda
 * respuesta de error sale como `ApiError` con su `code`. Lleva siempre
 * `X-Luma-Client-Key`: es lo que le dice a la API que es la app (sin
 * reCAPTCHA, refresh en el cuerpo).
 */
export async function request<T>(
  api: ApiContext,
  path: string,
  options: { method?: 'GET' | 'POST'; body?: unknown; accessToken?: string } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(apiUrl(api.target, path), {
      method: options.method ?? (options.body === undefined ? 'GET' : 'POST'),
      headers: {
        Accept: 'application/json',
        ...(options.body !== undefined && { 'Content-Type': 'application/json' }),
        'X-Luma-Client-Key': api.clientKey,
        ...(options.accessToken && { Authorization: `Bearer ${options.accessToken}` }),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(copy.common.noConnection, 0, 'NETWORK');
  }

  const envelope = (await response.json().catch(() => null)) as Envelope<T> | null;
  if (!response.ok || !envelope?.success) {
    throw new ApiError(
      envelope?.error || copy.common.unexpected,
      response.status,
      envelope?.code,
      envelope?.details,
    );
  }
  return envelope.data as T;
}
