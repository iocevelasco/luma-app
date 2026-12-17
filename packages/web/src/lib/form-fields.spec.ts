import { describe, expect, it } from 'vitest';
import { numberField } from './form-fields';

describe('numberField.setValueAs', () => {
  it('entiende coma decimal y separador de miles', () => {
    expect(numberField.setValueAs('1.500,50')).toBe(1500.5);
    expect(numberField.setValueAs('1,500.50')).toBe(1500.5);
    expect(numberField.setValueAs('2,5')).toBe(2.5);
    expect(numberField.setValueAs(' 120 ')).toBe(120);
  });

  it('vacío o ilegible es undefined', () => {
    expect(numberField.setValueAs('')).toBeUndefined();
    expect(numberField.setValueAs('abc')).toBeUndefined();
    expect(numberField.setValueAs(Number.NaN)).toBeUndefined();
  });
});
