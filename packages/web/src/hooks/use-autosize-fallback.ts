import { useEffect, useRef } from 'react';

/** `field-sizing: content` hace crecer un textarea solo; falta en Safari < 26.2 y en Firefox. */
export function supportsFieldSizing(): boolean {
  return (
    typeof window.CSS !== 'undefined' &&
    typeof window.CSS.supports === 'function' &&
    window.CSS.supports('field-sizing', 'content')
  );
}

/**
 * Para un textarea con `field-sizing-content`: donde el navegador no lo
 * entiende, lo hace crecer a mano con `scrollHeight` (el `max-h-*` sigue
 * poniendo el tope). Donde sí, no hace nada.
 *
 * `value` es el valor controlado: un cambio que no viene del teclado (limpiar
 * después de enviar) no dispara `input`, así que también se mide al cambiar.
 */
export function useAutosizeFallback<T extends HTMLTextAreaElement>(value?: unknown) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || supportsFieldSizing()) return;
    const resize = () => {
      element.style.height = 'auto';
      element.style.height = `${element.scrollHeight}px`;
    };
    resize();
    element.addEventListener('input', resize);
    return () => element.removeEventListener('input', resize);
  }, [value]);

  return ref;
}
