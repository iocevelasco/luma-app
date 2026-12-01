/**
 * Tokens de diseño de Luma: **la única fuente de los valores** que comparten la
 * web y la app móvil (DESIGN.md manda sobre qué significa cada uno).
 *
 * - App móvil: `packages/mobile/src/theme` los importa tal cual.
 * - Web: Tailwind v4 lee los tokens desde CSS, que no puede importar este
 *   archivo. `packages/web/src/index.css` repite los valores y
 *   `packages/web/src/lib/design-tokens.spec.ts` falla si alguno no coincide.
 *
 * Cambiar un color = cambiarlo acá y en `index.css`; el test avisa si falta uno.
 * Sin dependencias ni build, como `luma-logo.ts`.
 */

export interface LumaPalette {
  /** Canvas: el único fondo de página. */
  background: string;
  /** Tinta principal. */
  foreground: string;
  /** Superficie que se despega del canvas por color. */
  card: string;
  /** El único verde: relleno de la acción principal. */
  primary: string;
  /** Texto sobre `primary`. Nunca blanco. */
  primaryForeground: string;
  primaryPressed: string;
  /** Un escalón arriba de `card`: hovers, badges, pestañas. */
  secondary: string;
  /** Texto secundario. */
  mutedForeground: string;
  /** Peligro, no marca. */
  destructive: string;
  destructiveForeground: string;
  success: string;
  warning: string;
  /** Filete universal. */
  border: string;
  borderStrong: string;
  /** Borde de un campo en reposo. */
  input: string;
  /** Relleno de un campo de texto. */
  field: string;
  fieldDisabled: string;
  ring: string;
}

/** `:root` / `.surface-dark` en la web. El chrome del panel y la app móvil. */
export const LUMA_DARK: LumaPalette = {
  background: '#101010',
  foreground: '#f2f2f2',
  card: '#1a1a1a',
  primary: '#00d992',
  primaryForeground: '#101010',
  primaryPressed: '#10b981',
  secondary: '#242424',
  mutedForeground: '#bdbdbd',
  destructive: '#e8455a',
  destructiveForeground: '#101010',
  success: '#3dbd69',
  warning: '#e0a63a',
  border: '#3d3a39',
  borderStrong: '#57534e',
  input: '#3d3a39',
  field: '#252423',
  fieldDisabled: '#161616',
  ring: '#00d992',
};

/** `.surface-light` en la web: el área de contenido del panel. */
export const LUMA_LIGHT: LumaPalette = {
  background: '#f4f4f5',
  foreground: '#18181b',
  card: '#ffffff',
  primary: '#00d992',
  primaryForeground: '#101010',
  primaryPressed: '#10b981',
  secondary: '#ececef',
  mutedForeground: '#52525b',
  destructive: '#dc2626',
  destructiveForeground: '#ffffff',
  success: '#15803d',
  warning: '#b45309',
  border: '#e4e4e7',
  borderStrong: '#a1a1aa',
  input: '#d4d4d8',
  field: '#ffffff',
  fieldDisabled: '#e4e4e7',
  ring: '#059669',
};

/** Escala de radios en px (`--radius-*`). Botón y campo `md`; card `3xl`. */
export const LUMA_RADIUS = {
  xs: 4,
  sm: 6,
  md: 8,
  lg: 14,
  xl: 18,
  '2xl': 22,
  '3xl': 28,
} as const;

/** Cómo se llama cada token de la paleta en el CSS de la web. */
export const CSS_VAR_OF: Record<keyof LumaPalette, string> = {
  background: '--background',
  foreground: '--foreground',
  card: '--card',
  primary: '--primary',
  primaryForeground: '--primary-foreground',
  primaryPressed: '--primary-pressed',
  secondary: '--secondary',
  mutedForeground: '--muted-foreground',
  destructive: '--destructive',
  destructiveForeground: '--destructive-foreground',
  success: '--success',
  warning: '--warning',
  border: '--border',
  borderStrong: '--border-strong',
  input: '--input',
  field: '--field',
  fieldDisabled: '--field-disabled',
  ring: '--ring',
};
