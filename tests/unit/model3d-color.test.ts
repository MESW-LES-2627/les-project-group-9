import {describe, expect, it} from 'vitest';
import {modelColorOverride, modelColorTone} from '~/lib/model3d-color';

describe('modelColorTone', () => {
  it('maps known metals to their tone', () => {
    expect(modelColorTone('Gold')).toBe('#c9a253');
    expect(modelColorTone('Silver')).toBe('#bfc2c5');
    expect(modelColorTone('Rose gold')).toBe('#d3a08a');
    expect(modelColorTone('Platinum')).toBe('#d6d6d3');
  });

  it('accepts localized metal values', () => {
    expect(modelColorTone('Prata')).toBe('#bfc2c5');
    expect(modelColorTone('Ouro rosa')).toBe('#d3a08a');
    expect(modelColorTone('Argent')).toBe('#bfc2c5');
  });

  it('returns null for unsupported colours and empty values', () => {
    expect(modelColorTone('Blue')).toBeNull();
    expect(modelColorTone('')).toBeNull();
    expect(modelColorTone('   ')).toBeNull();
    expect(modelColorTone(null)).toBeNull();
    expect(modelColorTone(undefined)).toBeNull();
  });

  it('overrides only non-default metal tones', () => {
    expect(modelColorOverride('Gold')).toBeNull();
    expect(modelColorOverride('Silver')).toBe('#bfc2c5');
    expect(modelColorOverride('Rose gold')).toBe('#d3a08a');
    expect(modelColorOverride('Blue')).toBeNull();
    expect(modelColorOverride(null)).toBeNull();
  });
});
