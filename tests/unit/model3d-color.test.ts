import {describe, expect, it} from 'vitest';
import {
  findModelColorOption,
  resolveModelColor,
} from '~/lib/model3d-color';

describe('findModelColorOption', () => {
  it('finds colour and material options instead of sizes', () => {
    const options = [
      {name: 'Size', optionValues: [{name: '4'}, {name: '5'}]},
      {name: 'Material', optionValues: [{name: 'Gold'}, {name: 'Silver'}]},
    ];
    expect(findModelColorOption(options)?.name).toBe('Material');
  });

  it('returns null when the product has no colour option', () => {
    expect(findModelColorOption(null)).toBeNull();
    expect(
      findModelColorOption([{name: 'Size', optionValues: [{name: '4'}]}]),
    ).toBeNull();
  });
});

describe('resolveModelColor', () => {
  it('keeps the original material for the default metal', () => {
    expect(resolveModelColor('Gold', 'Gold')).toEqual({
      kind: 'default',
      tone: '#c9a253',
    });
  });

  it('overrides a supported non-default metal', () => {
    expect(resolveModelColor('Silver', 'Gold')).toEqual({
      kind: 'override',
      tone: '#bfc2c5',
    });
    expect(resolveModelColor('Rose gold', 'Gold')).toEqual({
      kind: 'override',
      tone: '#d3a08a',
    });
  });

  it('accepts localized metal values', () => {
    expect(resolveModelColor('Prata', 'Ouro')).toEqual({
      kind: 'override',
      tone: '#bfc2c5',
    });
    expect(resolveModelColor('Argent', 'Or')).toEqual({
      kind: 'override',
      tone: '#bfc2c5',
    });
  });

  it('returns unsupported for unknown colours and none for empty values', () => {
    expect(resolveModelColor('Blue', 'Gold')).toEqual({kind: 'unsupported'});
    expect(resolveModelColor('', 'Gold')).toEqual({kind: 'none'});
    expect(resolveModelColor('   ', 'Gold')).toEqual({kind: 'none'});
    expect(resolveModelColor(null, 'Gold')).toEqual({kind: 'none'});
    expect(resolveModelColor(undefined)).toEqual({kind: 'none'});
  });
});
