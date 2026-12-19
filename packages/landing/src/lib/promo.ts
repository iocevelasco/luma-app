import { useEffect, useState } from 'react';

/**
 * La promoción de lanzamiento, repetida a mano como el resto de los precios de
 * la landing (no lee la API). La regla de verdad es `LAUNCH_PROMO` en
 * `@luma/shared/billing`: si cambia allá, cambia acá.
 *
 * Fin exclusivo: el 28 de febrero de 2027 a medianoche de Caracas.
 */
export const PROMO_ENDS_AT = Date.parse('2027-03-01T04:00:00.000Z');

/**
 * ¿Se muestra la promo? El HTML prerenderizado la trae; al montar se esconde
 * sola si ya pasó la fecha, por si la landing no se volvió a desplegar.
 */
export function usePromoActive(): boolean {
  const [active, setActive] = useState(true);
  useEffect(() => {
    if (Date.now() >= PROMO_ENDS_AT) setActive(false);
  }, []);
  return active;
}
