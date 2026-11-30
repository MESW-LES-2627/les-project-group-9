import {describe, expect, it} from 'vitest';
import {
  ENGRAVING_LENGTH_CAP,
  customizationAttributes,
  customizationLineDetails,
  customizationLineImage,
  customizationPreviewImage,
  gemColorImageForLabel,
  parseGemOptions,
  parsePersonalizationAddon,
  engravingLength,
  hasCustomizationAttributes,
  initialCustomizationChoice,
  isAllowedGemColor,
  isEngravingWithinLimit,
  normalizeEngraving,
  validateCustomizationAttributes,
  validateEngraving,
  parseEngravingMaxLength,
  parseGemColorChoices,
  parseProductCustomization,
  type ProductCustomization,
} from '~/lib/customization';

const mf = (value: string) => ({value});

describe('parseProductCustomization', () => {
  it('returns null when the product is not marked as customizable', () => {
    expect(parseProductCustomization({})).toBeNull();
    expect(
      parseProductCustomization({
        customizable: mf('false'),
        customizationGemColors: mf('["Ruby"]'),
        engravingMaxLength: mf('10'),
      }),
    ).toBeNull();
  });

  it('returns the allowed gem colors and engraving limit', () => {
    expect(
      parseProductCustomization({
        customizable: mf('true'),
        customizationGemColors: mf('["Ruby red", "Sapphire"]'),
        engravingMaxLength: mf('12'),
      }),
    ).toEqual({
      gemColors: [
        {value: 'ruby-red', label: 'Ruby red'},
        {value: 'sapphire', label: 'Sapphire'},
      ],
      engravingMaxLength: 12,
    });
  });

  it('keeps one option when only gem colors or only engraving is set', () => {
    expect(
      parseProductCustomization({
        customizable: mf('true'),
        customizationGemColors: mf('["Ruby"]'),
      }),
    ).toEqual({
      gemColors: [{value: 'ruby', label: 'Ruby'}],
      engravingMaxLength: null,
    });
    expect(
      parseProductCustomization({
        customizable: mf('true'),
        engravingMaxLength: mf('8'),
      }),
    ).toEqual({gemColors: [], engravingMaxLength: 8});
  });

  it('returns null when customizable but no valid option is set', () => {
    expect(parseProductCustomization({customizable: mf('true')})).toBeNull();
    expect(
      parseProductCustomization({
        customizable: mf('true'),
        customizationGemColors: mf('not json'),
        engravingMaxLength: mf('0'),
      }),
    ).toBeNull();
  });
});

describe('parseGemColorChoices', () => {
  it('trims labels and removes duplicates by slug', () => {
    expect(parseGemColorChoices('[" Ruby red ", "ruby red", "Safira"]')).toEqual([
      {value: 'ruby-red', label: 'Ruby red'},
      {value: 'safira', label: 'Safira'},
    ]);
  });

  it.each([null, '', 'not json', '"Ruby"', '{"a":1}', '[1, null, "  "]'])(
    'returns no choices for %j',
    (value) => {
      expect(parseGemColorChoices(value)).toEqual([]);
    },
  );
});

describe('parseEngravingMaxLength', () => {
  it('accepts a positive integer', () => {
    expect(parseEngravingMaxLength('12')).toBe(12);
  });

  it('caps the limit', () => {
    expect(parseEngravingMaxLength('999')).toBe(ENGRAVING_LENGTH_CAP);
  });

  it.each([null, '', '0', '-3', '2.5', 'abc'])('returns null for %j', (value) => {
    expect(parseEngravingMaxLength(value)).toBeNull();
  });
});

describe('engraving normalization and validation', () => {
  it('trims, composes accents and keeps the shopper casing', () => {
    expect(normalizeEngraving('  Ana\u00a0 Maria  ')).toBe('Ana Maria');
    expect(normalizeEngraving('e\u0301')).toBe('é');
  });

  it('counts code points, not UTF-16 units', () => {
    expect(engravingLength('é')).toBe(1);
    expect(engravingLength('Ana')).toBe(3);
  });

  it('accepts names, numbers and simple punctuation', () => {
    for (const value of [
      'Ana',
      'Ana Maria',
      'A & J',
      '18/11/2026',
      'Best friends!',
      'O’Neill',
    ]) {
      expect(validateEngraving(40, value)).toBeNull();
    }
  });

  it('rejects markup, emoji, newlines and hidden characters', () => {
    for (const value of [
      '<b>Ana</b>',
      'Ana😊',
      'Ana\nB',
      'Ana\tB',
      'Ana\u200b',
      'Ana\u202e',
    ]) {
      expect(validateEngraving(5, value)).toBe('invalid-characters');
    }
  });

  it('rejects text over the limit', () => {
    expect(validateEngraving(5, 'Anabel')).toBe('too-long');
    expect(validateEngraving(5, '  Ana  ')).toBeNull();
  });

  it('treats empty and whitespace-only as valid', () => {
    expect(validateEngraving(5, '')).toBeNull();
    expect(validateEngraving(5, '   ')).toBeNull();
  });
});

describe('choice validation', () => {
  const customization: ProductCustomization = {
    gemColors: [{value: 'ruby', label: 'Ruby'}],
    engravingMaxLength: 5,
  };

  it('accepts only the gem colors the admin allowed', () => {
    expect(isAllowedGemColor(customization, 'ruby')).toBe(true);
    expect(isAllowedGemColor(customization, 'emerald')).toBe(false);
  });

  it('enforces the engraving limit', () => {
    expect(isEngravingWithinLimit(customization, 'Ana')).toBe(true);
    expect(isEngravingWithinLimit(customization, 'Maria')).toBe(true);
    expect(isEngravingWithinLimit(customization, 'Mariana')).toBe(false);
  });

  it('rejects any engraving when engraving is not offered', () => {
    expect(
      isEngravingWithinLimit({...customization, engravingMaxLength: null}, 'A'),
    ).toBe(false);
  });
});

describe('customizationAttributes', () => {
  const customization: ProductCustomization = {
    gemColors: [
      {value: 'ruby-red', label: 'Ruby red'},
      {value: 'sapphire', label: 'Sapphire'},
    ],
    engravingMaxLength: 10,
  };

  it('starts with the first gem color and no engraving', () => {
    expect(initialCustomizationChoice(customization)).toEqual({
      gemColor: 'ruby-red',
      engraving: '',
    });
    expect(initialCustomizationChoice(null)).toEqual({gemColor: '', engraving: ''});
  });

  it('stores the gem color by its label and the trimmed engraving', () => {
    expect(
      customizationAttributes(customization, {
        gemColor: 'sapphire',
        engraving: '  Ana  ',
      }),
    ).toEqual([
      {key: 'Gem color', value: 'Sapphire'},
      {key: 'Engraving', value: 'Ana'},
    ]);
  });

  it('leaves out an empty engraving and unknown gem colors', () => {
    expect(
      customizationAttributes(customization, {gemColor: 'emerald', engraving: '   '}),
    ).toEqual([]);
  });

  it('adds nothing for a product that is not customizable', () => {
    expect(
      customizationAttributes(null, {gemColor: 'ruby-red', engraving: 'Ana'}),
    ).toEqual([]);
  });
});

describe('validateCustomizationAttributes', () => {
  const customization: ProductCustomization = {
    gemColors: [{value: 'ruby-red', label: 'Ruby red'}],
    engravingMaxLength: 5,
  };
  const gem = (value: string) => ({key: 'Gem color', value});
  const engraving = (value: string) => ({key: 'Engraving', value});

  it('accepts allowed choices and normalises them', () => {
    expect(
      validateCustomizationAttributes(customization, [
        gem('RUBY red'),
        engraving(' Ana '),
        {key: 'gift_note', value: 'Hi'},
      ]),
    ).toEqual({
      ok: true,
      attributes: [
        {key: 'Gem color', value: 'Ruby red'},
        {key: 'Engraving', value: 'Ana'},
        {key: 'gift_note', value: 'Hi'},
      ],
    });
  });

  it('drops a blank engraving', () => {
    expect(
      validateCustomizationAttributes(customization, [engraving('   ')]),
    ).toEqual({ok: true, attributes: []});
  });

  it('rejects customization on a product that is not customizable', () => {
    expect(validateCustomizationAttributes(null, [gem('Ruby red')])).toEqual({
      ok: false,
      error: 'not-customizable',
    });
  });

  it('rejects a gem color the admin did not allow', () => {
    expect(
      validateCustomizationAttributes(customization, [gem('Emerald')]),
    ).toEqual({ok: false, error: 'gem-color-not-allowed'});
  });

  it.each(['Mariana', 'A\nB', 'A\u0000'])(
    'rejects the engraving %j',
    (value) => {
      expect(
        validateCustomizationAttributes(customization, [engraving(value)]),
      ).toEqual({ok: false, error: 'engraving-not-allowed'});
    },
  );

  it.each(['Ana😊', 'Ana\u200b', 'Ana\u202e', '<b>Ana</b>'])(
    'rejects the disallowed engraving %j',
    (value) => {
      expect(
        validateCustomizationAttributes(customization, [engraving(value)]),
      ).toEqual({ok: false, error: 'engraving-not-allowed'});
    },
  );

  it('preserves case and normalizes whitespace in the cart attribute', () => {
    expect(
      validateCustomizationAttributes(
        {...customization, engravingMaxLength: 20},
        [engraving('  Ana\u00a0 Maria  ')],
      ),
    ).toEqual({
      ok: true,
      attributes: [{key: 'Engraving', value: 'Ana Maria'}],
    });
  });

  it('rejects an engraving when the product offers none', () => {
    expect(
      validateCustomizationAttributes(
        {...customization, engravingMaxLength: null},
        [engraving('A')],
      ),
    ).toEqual({ok: false, error: 'engraving-not-allowed'});
  });

  it('rejects the same customization key twice', () => {
    expect(
      validateCustomizationAttributes(customization, [
        gem('Ruby red'),
        gem('Ruby red'),
      ]),
    ).toEqual({ok: false, error: 'duplicate-attribute'});
  });
});

describe('customization helpers for cart lines', () => {
  it('detects customization attributes', () => {
    expect(hasCustomizationAttributes([{key: 'Engraving', value: 'A'}])).toBe(true);
    expect(hasCustomizationAttributes([{key: 'gift_note', value: 'A'}])).toBe(false);
    expect(hasCustomizationAttributes(null)).toBe(false);
  });

  it('lists the details of a line in a fixed order', () => {
    expect(
      customizationLineDetails([
        {key: 'Engraving', value: 'Ana'},
        {key: 'gift_note', value: 'Hi'},
        {key: 'Gem color', value: 'Ruby'},
      ]),
    ).toEqual([
      {field: 'gemColor', value: 'Ruby'},
      {field: 'engraving', value: 'Ana'},
    ]);
    expect(customizationLineDetails([{key: 'Engraving', value: null}])).toEqual([]);
  });
});

const photo = (name: string) => ({
  url: `https://cdn.example.com/${name}.jpg`,
  altText: null,
  width: 1000,
  height: 1000,
});

/** A `gem_option` metaobject node as the Storefront API returns it. */
const gemOption = (name: string | null, imageName?: string) => ({
  name: name === null ? null : {value: name},
  image: imageName ? {reference: {image: photo(imageName)}} : null,
});

describe('gem options with photos', () => {
  it('reads the name and photo of each gem option, skipping blanks and duplicates', () => {
    expect(
      parseGemOptions([
        gemOption(' Ruby ', 'ruby'),
        gemOption('Sapphire'),
        gemOption('ruby', 'other'),
        gemOption(null),
        gemOption('  '),
      ]),
    ).toEqual([
      {value: 'ruby', label: 'Ruby', image: photo('ruby')},
      {value: 'sapphire', label: 'Sapphire'},
    ]);
  });

  it('reads the swatch picture shown on the gem button', () => {
    expect(
      parseGemOptions([
        {
          name: {value: 'Emerald'},
          image: {reference: {image: photo('emerald')}},
          swatch: {reference: {image: photo('emerald-swatch')}},
        },
        {name: {value: 'Ruby'}, swatch: {reference: {image: {url: ''}}}},
      ]),
    ).toEqual([
      {
        value: 'emerald',
        label: 'Emerald',
        image: photo('emerald'),
        swatch: photo('emerald-swatch'),
      },
      {value: 'ruby', label: 'Ruby'},
    ]);
  });

  it('ignores reference nodes that are not gem options', () => {
    expect(parseGemOptions([{}])).toEqual([]);
    expect(parseGemOptions(null)).toEqual([]);
  });

  it('prefers gem options over the plain-text gem colour list', () => {
    const customization = parseProductCustomization({
      customizable: mf('true'),
      customizationGemColors: mf('["Emerald"]'),
      customizationGemOptions: {
        references: {nodes: [gemOption('Ruby', 'ruby')]},
      },
    });

    expect(customization?.gemColors).toEqual([
      {value: 'ruby', label: 'Ruby', image: photo('ruby')},
    ]);
  });

  it('falls back to the plain-text list when there are no gem options', () => {
    const customization = parseProductCustomization({
      customizable: mf('true'),
      customizationGemColors: mf('["Emerald"]'),
      customizationGemOptions: {references: {nodes: []}},
    });

    expect(customization?.gemColors).toEqual([
      {value: 'emerald', label: 'Emerald'},
    ]);
  });

  it('reads the blank-plate image and the engraving area', () => {
    const customization = parseProductCustomization({
      customizable: mf('true'),
      engravingMaxLength: mf('20'),
      personalizationImage: {reference: {image: photo('blank')}},
      engravingArea: mf('{"x":0.6,"y":0.65,"width":0.4,"height":0.1,"rotate":-8}'),
    });

    expect(customization).toEqual({
      gemColors: [],
      engravingMaxLength: 20,
      previewImage: photo('blank'),
      engravingArea: {x: 0.6, y: 0.65, width: 0.4, height: 0.1, rotate: -8},
    });
  });

  it('leaves out a malformed engraving area', () => {
    const customization = parseProductCustomization({
      customizable: mf('true'),
      engravingMaxLength: mf('20'),
      engravingArea: mf('{"x":2}'),
    });

    expect(customization).not.toHaveProperty('engravingArea');
  });

  it('accepts a gem option label at the cart check like any gem colour', () => {
    const customization = parseProductCustomization({
      customizable: mf('true'),
      customizationGemOptions: {references: {nodes: [gemOption('Ruby', 'ruby')]}},
    });

    expect(
      validateCustomizationAttributes(customization, [
        {key: 'Gem color', value: 'Ruby'},
      ]),
    ).toEqual({ok: true, attributes: [{key: 'Gem color', value: 'Ruby'}]});
    expect(
      validateCustomizationAttributes(customization, [
        {key: 'Gem color', value: 'Emerald'},
      ]),
    ).toEqual({ok: false, error: 'gem-color-not-allowed'});
  });
});

describe('preview photo choice', () => {
  const customization: ProductCustomization = {
    gemColors: [
      {value: 'ruby', label: 'Ruby', image: photo('ruby')},
      {value: 'sapphire', label: 'Sapphire'},
    ],
    engravingMaxLength: 20,
    previewImage: photo('blank'),
  };

  it('uses the chosen gem photo', () => {
    expect(customizationPreviewImage(customization, 'ruby', photo('variant'))).toEqual(
      photo('ruby'),
    );
  });

  it('falls back to the blank-plate image for a gem without a photo', () => {
    expect(
      customizationPreviewImage(customization, 'sapphire', photo('variant')),
    ).toEqual(photo('blank'));
  });

  it('falls back to the variant photo without a blank-plate image', () => {
    expect(
      customizationPreviewImage(
        {gemColors: [], engravingMaxLength: 20},
        '',
        photo('variant'),
      ),
    ).toEqual(photo('variant'));
    expect(
      customizationPreviewImage({gemColors: [], engravingMaxLength: 20}, '', null),
    ).toBeNull();
  });

  it('finds the gem photo by its stored label', () => {
    expect(gemColorImageForLabel(customization, 'Ruby')).toEqual(photo('ruby'));
    expect(gemColorImageForLabel(customization, 'Sapphire')).toBeNull();
    expect(gemColorImageForLabel(customization, 'Emerald')).toBeNull();
    expect(gemColorImageForLabel(null, 'Ruby')).toBeNull();
    expect(gemColorImageForLabel(customization, null)).toBeNull();
  });
});

describe('customizationLineImage', () => {
  const product = {
    customizable: mf('true'),
    customizationGemOptions: {
      references: {nodes: [gemOption('Ruby', 'ruby'), gemOption('Sapphire')]},
    },
  };

  it('returns the photo of the gem on the cart line', () => {
    expect(
      customizationLineImage(product, [
        {key: 'Gem color', value: 'Ruby'},
        {key: 'Engraving', value: 'Ana'},
      ]),
    ).toEqual(photo('ruby'));
  });

  it('returns null without a gem, a gem photo or product data', () => {
    expect(customizationLineImage(product, [{key: 'Engraving', value: 'Ana'}])).toBeNull();
    expect(
      customizationLineImage(product, [{key: 'Gem color', value: 'Sapphire'}]),
    ).toBeNull();
    expect(customizationLineImage(undefined, [{key: 'Gem color', value: 'Ruby'}])).toBeNull();
    expect(customizationLineImage({}, [{key: 'Gem color', value: 'Ruby'}])).toBeNull();
  });
});

describe('colour photos for variant colours', () => {
  const ring = {
    customizable: mf('true'),
    engravingMaxLength: mf('1'),
    personalizationColorImages: {
      references: {
        nodes: [
          gemOption('Gold', 'gold-blank'),
          gemOption('Silver', 'silver-blank'),
          gemOption('Rose'),
        ],
      },
    },
  };

  it('reads the colour photos and skips entries without an image', () => {
    expect(parseProductCustomization(ring)?.colorImages).toEqual([
      {value: 'gold', label: 'Gold', image: photo('gold-blank')},
      {value: 'silver', label: 'Silver', image: photo('silver-blank')},
    ]);
  });

  it('leaves colour photos out when there are none', () => {
    expect(
      parseProductCustomization({...ring, personalizationColorImages: null}),
    ).not.toHaveProperty('colorImages');
  });

  it('picks the photo of the selected variant colour, ignoring case', () => {
    const customization = parseProductCustomization(ring);
    if (!customization) throw new Error('expected a customization');

    expect(
      customizationPreviewImage(customization, '', photo('variant'), 'Silver'),
    ).toEqual(photo('silver-blank'));
    expect(
      customizationPreviewImage(customization, '', photo('variant'), 'GOLD'),
    ).toEqual(photo('gold-blank'));
  });

  it('falls back to the variant photo for a colour without a photo', () => {
    const customization = parseProductCustomization(ring);
    if (!customization) throw new Error('expected a customization');

    expect(
      customizationPreviewImage(customization, '', photo('variant'), 'Rose'),
    ).toEqual(photo('variant'));
    expect(
      customizationPreviewImage(customization, '', photo('variant'), null),
    ).toEqual(photo('variant'));
  });

  it('prefers the chosen gem photo over the colour photo', () => {
    const customization: ProductCustomization = {
      gemColors: [{value: 'ruby', label: 'Ruby', image: photo('ruby')}],
      engravingMaxLength: 1,
      colorImages: [{value: 'gold', label: 'Gold', image: photo('gold-blank')}],
      previewImage: photo('blank'),
    };

    expect(
      customizationPreviewImage(customization, 'ruby', null, 'Gold'),
    ).toEqual(photo('ruby'));
    expect(customizationPreviewImage(customization, '', null, 'Gold')).toEqual(
      photo('gold-blank'),
    );
  });
});

describe('personalization charge', () => {
  const reference = {
    id: 'gid://shopify/ProductVariant/addon',
    availableForSale: true,
    price: {amount: '10.0', currencyCode: 'EUR'},
  };

  it('reads the charge variant and its price', () => {
    expect(parsePersonalizationAddon(reference)).toEqual({
      variantId: reference.id,
      price: {amount: '10.0', currencyCode: 'EUR'},
      availableForSale: true,
    });
  });

  it('marks a charge that cannot be sold', () => {
    expect(
      parsePersonalizationAddon({...reference, availableForSale: false})
        ?.availableForSale,
    ).toBe(false);
  });

  it('treats a missing or unpriced reference as free', () => {
    expect(parsePersonalizationAddon(null)).toBeNull();
    expect(parsePersonalizationAddon({id: reference.id})).toBeNull();
  });

  it('adds the charge to the customization only when configured', () => {
    expect(
      parseProductCustomization({
        customizable: mf('true'),
        engravingMaxLength: mf('10'),
        personalizationAddon: {reference},
      })?.addon?.variantId,
    ).toBe(reference.id);
    expect(
      parseProductCustomization({
        customizable: mf('true'),
        engravingMaxLength: mf('10'),
      }),
    ).not.toHaveProperty('addon');
  });
});
