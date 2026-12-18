/**
 * `localStorage` que nunca tira.
 *
 * Leer `window.localStorage` puede lanzar `SecurityError` (o devolver `null`)
 * cuando la persona bloquea los datos de sitios, en Firefox estricto o en
 * WebViews de Android con el storage apagado. Si eso pasa en el arranque de la
 * sesión, la app queda en blanco antes de que exista un ErrorBoundary. Con esto
 * la sesión sigue en memoria mientras dure la pestaña.
 */
const memory = new Map<string, string>();

function storage(): Storage | null {
  try {
    const candidate = typeof window === 'undefined' ? null : window.localStorage;
    return candidate ?? null;
  } catch {
    return null;
  }
}

export const safeStorage = {
  getItem(key: string): string | null {
    try {
      const store = storage();
      if (store) return store.getItem(key);
    } catch {
      // cae a memoria
    }
    return memory.get(key) ?? null;
  },

  setItem(key: string, value: string): void {
    memory.set(key, value);
    try {
      storage()?.setItem(key, value);
    } catch {
      // cuota llena o storage bloqueado: queda en memoria
    }
  },

  removeItem(key: string): void {
    memory.delete(key);
    try {
      storage()?.removeItem(key);
    } catch {
      // nada que limpiar
    }
  },
};
