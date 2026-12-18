import {describe, expect, it} from 'vitest';
import {
  findModelColorOption,
  modelColorsFor,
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

  it('finds a colour option whose values are not metals', () => {
    const options = [{name: 'Color', optionValues: [{name: 'Blue'}, {name: 'Red'}]}];
    expect(findModelColorOption(options)?.name).toBe('Color');
  });

  it('takes the first colour or material option when there are two', () => {
    const options = [
      {name: 'Metal', optionValues: [{name: 'Silver'}, {name: 'Gold'}]},
      {name: 'Color', optionValues: [{name: 'Blue'}]},
    ];
    expect(findModelColorOption(options)?.name).toBe('Metal');
  });

  it('returns null when the product has no colour option', () => {
    expect(findModelColorOption(null)).toBeNull();
    expect(
      findModelColorOption([{name: 'Size', optionValues: [{name: '4'}]}]),
    ).toBeNull();
  });
});

describe('modelColorsFor', () => {
  const options = [
    {name: 'Size', optionValues: [{name: '5'}]},
    {name: 'Color', optionValues: [{name: 'Gold'}, {name: 'Silver'}]},
  ];

  it('gives the selected value of the colour option and its first value as the default', () => {
    expect(
      modelColorsFor(options, [
        {name: 'Size', value: '5'},
        {name: 'Color', value: 'Silver'},
      ]),
    ).toEqual({selected: 'Silver', default: 'Gold'});
  });

  it('uses the first listed value as the default, whatever its metal', () => {
    const silverFirst = [{name: 'Color', optionValues: [{name: 'Silver'}, {name: 'Gold'}]}];
    expect(modelColorsFor(silverFirst, [{name: 'Color', value: 'Gold'}])).toEqual({
      selected: 'Gold',
      default: 'Silver',
    });
  });

  it('has no colours without a colour option or a selection for it', () => {
    expect(modelColorsFor([{name: 'Size', optionValues: [{name: '5'}]}], [{name: 'Size', value: '5'}])).toEqual({
      selected: null,
      default: null,
    });
    expect(modelColorsFor(null, null)).toEqual({selected: null, default: null});
    expect(modelColorsFor(options, [{name: 'Size', value: '5'}])).toEqual({selected: null, default: 'Gold'});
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

  it('overrides every metal when the default is missing or not a metal', () => {
    for (const fallback of [null, '', '  ', 'Blue']) {
      expect(resolveModelColor('Silver', fallback)).toEqual({kind: 'override', tone: '#bfc2c5'});
    }
  });

  it('ignores case and surrounding spaces', () => {
    expect(resolveModelColor('  silver ', 'GOLD')).toEqual({kind: 'override', tone: '#bfc2c5'});
    expect(resolveModelColor('gold', ' Gold ')).toEqual({kind: 'default', tone: '#c9a253'});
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
