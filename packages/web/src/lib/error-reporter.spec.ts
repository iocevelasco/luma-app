import { beforeEach, describe, expect, it } from 'vitest';
import { buildErrorReport, resetErrorReporter } from './error-reporter';

describe('buildErrorReport', () => {
  beforeEach(() => resetErrorReporter());

  it('arma el reporte con nombre, mensaje, stack y versión', () => {
    const report = buildErrorReport({ kind: 'error', error: new TypeError('x is not a function') });
    expect(report).toMatchObject({
      kind: 'error',
      message: 'TypeError: x is not a function',
      path: window.location.pathname,
    });
    expect(report?.stack).toBeTruthy();
  });

  it('no repite el mismo mensaje', () => {
    expect(buildErrorReport({ kind: 'error', error: 'boom' })).not.toBeNull();
    expect(buildErrorReport({ kind: 'error', error: 'boom' })).toBeNull();
  });

  it('corta a los 10 reportes por página', () => {
    for (let i = 0; i < 10; i += 1) buildErrorReport({ kind: 'error', error: `e${i}` });
    expect(buildErrorReport({ kind: 'error', error: 'uno más' })).toBeNull();
  });

  it('descarta lo que no es nuestro', () => {
    expect(buildErrorReport({ kind: 'error', error: 'Script error.' })).toBeNull();
    expect(
      buildErrorReport({ kind: 'error', error: 'ResizeObserver loop completed with undelivered notifications.' }),
    ).toBeNull();
    const fromExtension = new Error('ext');
    fromExtension.stack = 'Error: ext\n    at chrome-extension://abc/content.js:1:1';
    expect(buildErrorReport({ kind: 'error', error: fromExtension })).toBeNull();
  });

  it('acepta un rechazo que no es un Error', () => {
    expect(buildErrorReport({ kind: 'unhandledrejection', error: { code: 42 } })?.message).toBe('{"code":42}');
  });
});
