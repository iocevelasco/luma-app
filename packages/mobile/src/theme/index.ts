/**
 * Los mismos tonos del panel (DESIGN.md): canvas #101010 y un único verde
 * #00d992. Todo color, radio y espacio de la app sale de acá.
 */
export const colors = {
  background: '#101010',
  /** Superficie un tono arriba del canvas: campos y casillas. */
  card: '#1a1a1a',
  text: '#f2f2f2',
  muted: '#a3a3a3',
  primary: '#00d992',
  onPrimary: '#101010',
  border: '#2a2a2a',
  danger: '#e8455a',
  /** Superficie clara: el botón de Google y el de crear cuenta, como en la web. */
  light: '#ffffff',
  onLight: '#1f1f1f',
  lightBorder: '#dadce0',
};

export const radius = {
  /** Botones, campos. */
  control: 10,
  /** Tarjetas: un escalón arriba de sus hijos. */
  card: 16,
  checkbox: 6,
};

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
