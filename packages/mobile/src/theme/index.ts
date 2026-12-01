import { LUMA_DARK, LUMA_LIGHT, LUMA_RADIUS } from '../../../../shared/brand/tokens';

/**
 * El tema de la app sale de los tokens compartidos con la web
 * (`/shared/brand/tokens.ts`): un color se cambia ahí, una sola vez. Acá sólo
 * se les pone el nombre que usan las pantallas. La app vive en el canvas
 * oscuro; lo claro (Google, crear cuenta) toma la paleta clara.
 */
export const colors = {
  background: LUMA_DARK.background,
  /** Superficie un tono arriba del canvas. */
  card: LUMA_DARK.card,
  /** Relleno de campos y casillas. */
  field: LUMA_DARK.field,
  text: LUMA_DARK.foreground,
  muted: LUMA_DARK.mutedForeground,
  primary: LUMA_DARK.primary,
  onPrimary: LUMA_DARK.primaryForeground,
  border: LUMA_DARK.border,
  input: LUMA_DARK.input,
  danger: LUMA_DARK.destructive,
  /** Superficie clara: el botón de Google y el de crear cuenta, como en la web. */
  light: LUMA_LIGHT.card,
  onLight: LUMA_LIGHT.foreground,
  lightBorder: LUMA_LIGHT.border,
};

export const radius = {
  /** Botones y campos (`rounded-md` en la web). */
  control: LUMA_RADIUS.md,
  /** Tarjetas (`rounded-3xl`). */
  card: LUMA_RADIUS['3xl'],
  checkbox: LUMA_RADIUS.xs,
};

/** Espacios y tamaños propios de la app: React Native no usa la escala de Tailwind. */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

export const font = {
  title: 28,
  body: 16,
  small: 14,
};
