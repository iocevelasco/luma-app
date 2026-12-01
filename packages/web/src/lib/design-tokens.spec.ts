import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CSS_VAR_OF,
  LUMA_DARK,
  LUMA_LIGHT,
  LUMA_RADIUS,
  type LumaPalette,
} from '@shared/brand/tokens';

/**
 * Tailwind v4 lee los tokens desde CSS y no puede importar `tokens.ts`, así
 * que `index.css` los repite. Este test es lo que impide que la web y la app
 * móvil se separen: si cambiás un color, cambialo en los dos lados.
 */
const css = readFileSync(resolve(__dirname, '../index.css'), 'utf8');

/** El cuerpo del primer bloque que abre con `selector {`. */
function block(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`No está el bloque ${selector} en index.css`);
  return css.slice(start, css.indexOf('\n}', start));
}

function cssVar(body: string, name: string): string | undefined {
  const match = body.match(new RegExp(`^\\s*${name}:\\s*([^;]+);`, 'm'));
  return match?.[1].trim().toLowerCase();
}

function expectPalette(body: string, palette: LumaPalette) {
  for (const [token, name] of Object.entries(CSS_VAR_OF) as [keyof LumaPalette, string][]) {
    expect({ token, value: cssVar(body, name) }).toEqual({ token, value: palette[token].toLowerCase() });
  }
}

describe('tokens de diseño compartidos con la app móvil', () => {
  it('la paleta oscura de index.css es la de shared/brand/tokens.ts', () => {
    expectPalette(block(':root,\n.dark,\n.surface-dark'), LUMA_DARK);
  });

  it('la paleta clara (.surface-light) es la de shared/brand/tokens.ts', () => {
    expectPalette(block('.surface-light'), LUMA_LIGHT);
  });

  it('la escala de radios es la de shared/brand/tokens.ts', () => {
    for (const [step, px] of Object.entries(LUMA_RADIUS)) {
      expect({ step, value: cssVar(css, `--radius-${step}`) }).toEqual({ step, value: `${px}px` });
    }
  });
});
