import { useEffect, useState } from 'react';
import { authApi, type PublicConfig } from '../api/auth';
import type { ApiContext } from '../api/client';

/** Se pide una vez por apertura de la app: es configuración del entorno. */
let cached: Promise<PublicConfig | null> | null = null;

/**
 * La configuración pública de la API (`/api/public/config`). Si falla, la app
 * sigue sin lo opcional (Google), nunca bloquea el login con contraseña.
 */
export function usePublicConfig(api: ApiContext): PublicConfig | null {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  useEffect(() => {
    let alive = true;
    if (!cached) {
      cached = authApi.publicConfig(api).catch(() => {
        cached = null; // reintenta en la próxima pantalla
        return null;
      });
    }
    void cached.then((value) => {
      if (alive) setConfig(value);
    });
    return () => {
      alive = false;
    };
  }, [api]);
  return config;
}
