import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { useAutosizeFallback } from './use-autosize-fallback';

function Box({ value }: { value: string }) {
  const ref = useAutosizeFallback<HTMLTextAreaElement>(value);
  return <textarea ref={ref} value={value} readOnly data-testid="box" />;
}

describe('useAutosizeFallback', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sin field-sizing, ajusta el alto al contenido', () => {
    vi.stubGlobal('CSS', { supports: () => false });
    vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get').mockReturnValue(120);
    const { getByTestId } = render(<Box value="hola" />);
    expect((getByTestId('box') as HTMLTextAreaElement).style.height).toBe('120px');
  });

  it('con field-sizing no toca nada', () => {
    vi.stubGlobal('CSS', { supports: () => true });
    const { getByTestId } = render(<Box value="hola" />);
    expect((getByTestId('box') as HTMLTextAreaElement).style.height).toBe('');
  });
});
