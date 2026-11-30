import {describe, expect, it} from 'vitest';
import {
  isColorOption,
  isSizeOption,
  isVisibleProductOption,
  personalizationColorOption,
  selectedColorValue,
} from '../../app/lib/options';

describe('isColorOption', () => {
  it.each(['Color', 'Colour', 'Finish', 'Metal'])(
    'recognises the English %s option',
    (name) => {
      expect(isColorOption(name)).toBe(true);
    },
  );

  it.each(['Cor', 'Acabamento', 'Couleur', 'Finition'])(
    'recognises the localized %s option',
    (name) => {
      expect(isColorOption(name)).toBe(true);
    },
  );

  it.each(['Cor da banda', 'Band color'])(
    'recognises the compound %s option',
    (name) => {
      expect(isColorOption(name)).toBe(true);
    },
  );

  it.each(['Size', 'Tamanho', 'Title', 'Gemstone'])(
    'rejects the %s option',
    (name) => {
      expect(isColorOption(name)).toBe(false);
    },
  );
});

describe('isSizeOption', () => {
  it.each(['Size', 'Tamanho', 'Taille'])(
    'recognises the %s option',
    (name) => {
      expect(isSizeOption(name)).toBe(true);
    },
  );

  it.each(['Color', 'Cor', 'Title', 'Gemstone'])(
    'rejects the %s option',
    (name) => {
      expect(isSizeOption(name)).toBe(false);
    },
  );
});

describe('isVisibleProductOption', () => {
  it.each(['Color', 'Cor', 'Couleur', 'Metal'])(
    'shows a single-value colour option (%s)',
    (name) => {
      expect(isVisibleProductOption(name, 1)).toBe(true);
    },
  );

  it.each(['Size', 'Title'])('hides a single-value %s option', (name) => {
    expect(isVisibleProductOption(name, 1)).toBe(false);
  });

  it('shows any option with a choice', () => {
    expect(isVisibleProductOption('Size', 2)).toBe(true);
    expect(isVisibleProductOption('Color', 3)).toBe(true);
  });

  it('hides an option without values', () => {
    expect(isVisibleProductOption('Color', 0)).toBe(false);
  });
});

describe('selectedColorValue', () => {
  it('returns the value of the colour option, in any language', () => {
    expect(
      selectedColorValue([
        {name: 'Size', value: '7'},
        {name: 'Color', value: 'Silver'},
      ]),
    ).toBe('Silver');
    expect(selectedColorValue([{name: 'Cor', value: 'Dourado'}])).toBe('Dourado');
  });

  it('returns null without a colour option', () => {
    expect(selectedColorValue([{name: 'Size', value: '7'}])).toBeNull();
    expect(selectedColorValue(null)).toBeNull();
  });
});

describe('personalizationColorOption', () => {
  const option = (name: string, values: number) => ({
    name,
    optionValues: Array.from({length: values}, (_, i) => ({name: `v${i}`})),
  });

  it('returns the colour option when it has a choice', () => {
    const color = option('Cor', 2);
    expect(personalizationColorOption([option('Size', 5), color])).toBe(color);
  });

  it('returns null for a single colour or no colour option', () => {
    expect(personalizationColorOption([option('Color', 1)])).toBeNull();
    expect(personalizationColorOption([option('Size', 3)])).toBeNull();
    expect(personalizationColorOption([])).toBeNull();
  });
});
