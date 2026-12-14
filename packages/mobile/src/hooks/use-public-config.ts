import { useEffect, useState } from 'react';
import { authApi, type PublicConfig } from '../api/auth';
import type { ApiContext } from '../api/client';

export type PublicConfigState =
  | { status: 'loading'; config: null }
  | { status: 'ready'; config: PublicConfig }
  /** No se pudo leer: la app sigue sin lo opcional (Google). */
  | { status: 'unavailable'; config: null };

/** Se pide una vez por apertura de la app: es configuración del entorno. */
let cached: Promise<PublicConfig | null> | null = null;
/** TEMPORAL (diagnóstico del botón de Google): por qué falló la lectura. */
export let publicConfigError: string | null = null;

/**
 * La configuración pública de la API (`/api/public/config`). Si falla, nunca
 * bloquea el login con contraseña; se vuelve a pedir en la próxima pantalla.
 */
export function usePublicConfig(api: ApiContext): PublicConfigState {
  const [state, setState] = useState<PublicConfigState>({ status: 'loading', config: null });
  useEffect(() => {
    let alive = true;
    if (!cached) {
      cached = authApi.publicConfig(api).catch((cause: unknown) => {
        publicConfigError = cause instanceof Error ? cause.message : String(cause);
        cached = null;
        return null;
      });
    }
    void cached.then((config) => {
      if (!alive) return;
      setState(config ? { status: 'ready', config } : { status: 'unavailable', config: null });
    });
    return () => {
      alive = false;
    };
  }, [api]);
  return state;
}
