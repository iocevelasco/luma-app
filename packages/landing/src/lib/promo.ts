import { useEffect, useState } from 'react';

/**
 * La promoción de lanzamiento, repetida a mano como el resto de los precios de
 * la landing (no lee la API). La regla de verdad es `LAUNCH_PROMO` en
 * `@luma/shared/billing`: si cambia allá, cambia acá.
 *
 * Fin exclusivo: el 28 de febrero de 2027 a medianoche de Caracas.
 */
export const PROMO_ENDS_AT = Date.parse('2027-03-01T04:00:00.000Z');

/** Lo inyecta `vite.config.ts` al armar: el mismo valor en el prerender y en el navegador. */
declare const __LANDING_BUILT_AT__: number;

/**
 * ¿Se muestra la promo? Arranca con la fecha del build, así el HTML prerenderizado
 * y la hidratación coinciden y un build posterior al fin ya no la trae. Al montar
 * se esconde si ya pasó la fecha, por si la landing no se volvió a desplegar:
 * pasado el 28 de febrero hay que redesplegarla para sacarla del HTML.
 */
export function usePromoActive(): boolean {
  const [active, setActive] = useState(__LANDING_BUILT_AT__ < PROMO_ENDS_AT);
  useEffect(() => {
    if (Date.now() >= PROMO_ENDS_AT) setActive(false);
  }, []);
  return active;
}
