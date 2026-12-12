import {describe, expect, it} from 'vitest';
import {metalTone, optionKind} from '../../app/lib/product-page/option-kind';
import {
  materialThumb,
  type ThumbVariant,
} from '../../app/lib/product-page/material-thumb';

describe('optionKind', () => {
  it('treats a colour option whose values are all metals as a material', () => {
    expect(optionKind('Color', ['Gold', 'Silver'])).toBe('material');
    expect(optionKind('Cor', ['Ouro', 'Prata'])).toBe('material');
    expect(optionKind('Couleur', ['Or', 'Argent', 'Or rose'])).toBe('material');
  });

  it('keeps a genuine colour option a colour selector', () => {
    expect(optionKind('Color', ['Blue', 'Clear', 'Pink'])).toBe('colour');
    expect(optionKind('Band color', ['Burgundy'])).toBe('colour');
  });

  it('keeps the option a colour selector when one value is not a known metal', () => {
    expect(optionKind('Color', ['Gold', 'Champagne'])).toBe('colour');
  });

  it('treats an option named material, metal, finish or plating as a material', () => {
    expect(optionKind('Material', ['Brass'])).toBe('material');
    expect(optionKind('Acabamento', ['Mate'])).toBe('material');
    expect(optionKind('Finition', ['Brossé'])).toBe('material');
  });

  it('recognises sizes before anything else', () => {
    expect(optionKind('Size', ['4', '4.5'])).toBe('size');
    expect(optionKind('Tamanho', ['M'])).toBe('size');
  });

  it('falls back to text for other options', () => {
    expect(optionKind('Length', ['40 cm', '45 cm'])).toBe('text');
    expect(optionKind('Title', ['Default Title'])).toBe('text');
  });

  it('has no colour option without values', () => {
    expect(optionKind('Color', [])).toBe('colour');
  });
});

describe('metalTone', () => {
  it('knows metals in every supported language', () => {
    expect(metalTone('Gold')).toBe(metalTone('Ouro'));
    expect(metalTone('Silver')).toBe(metalTone('Argent'));
    expect(metalTone('Rose gold')).toBe(metalTone('Or rose'));
  });

  it('returns null for anything else', () => {
    expect(metalTone('Blue')).toBeNull();
  });
});

const variant = (color: string, size: string, url?: string): ThumbVariant => ({
  image: url ? {url} : null,
  selectedOptions: [
    {name: 'Color', value: color},
    {name: 'Size', value: size},
  ],
});

describe('materialThumb', () => {
  const selected = [
    {name: 'Color', value: 'Gold'},
    {name: 'Size', value: '5'},
  ];

  it('uses a Shopify swatch image first', () => {
    expect(
      materialThumb({
        optionName: 'Color',
        value: {
          name: 'Silver',
          swatch: {image: {previewImage: {url: 'https://cdn/swatch.png'}}},
          variant: variant('Silver', '5', 'https://cdn/silver.jpg'),
        },
        selected,
        knownVariants: [],
      }),
    ).toEqual({kind: 'image', url: 'https://cdn/swatch.png', source: 'swatch'});
  });

  it('then the variant with this value and the other current selections', () => {
    expect(
      materialThumb({
        optionName: 'Color',
        value: {
          name: 'Silver',
          variant: variant('Silver', '5', 'https://cdn/silver-5.jpg'),
          firstSelectableVariant: variant(
            'Silver',
            '4',
            'https://cdn/silver-4.jpg',
          ),
        },
        selected,
        knownVariants: [],
      }),
    ).toMatchObject({
      url: 'https://cdn/silver-5.jpg',
      source: 'matching-variant',
    });
  });

  it('then the first selectable variant when the matching one has no image', () => {
    expect(
      materialThumb({
        optionName: 'Color',
        value: {
          name: 'Silver',
          variant: variant('Silver', '5'),
          firstSelectableVariant: variant(
            'Silver',
            '4',
            'https://cdn/silver-4.jpg',
          ),
        },
        selected,
        knownVariants: [],
      }),
    ).toMatchObject({
      url: 'https://cdn/silver-4.jpg',
      source: 'first-selectable',
    });
  });

  it('then any variant with this value', () => {
    expect(
      materialThumb({
        optionName: 'Color',
        value: {
          name: 'Silver',
          variant: variant('Silver', '9', 'https://cdn/silver-9.jpg'),
        },
        selected,
        knownVariants: [],
      }),
    ).toMatchObject({url: 'https://cdn/silver-9.jpg', source: 'any-variant'});
  });

  it('skips an image that another value also uses (ring Silver variants carrying the Gold photo)', () => {
    const gold = 'https://cdn/gold-ring.jpg?v=1';
    const result = materialThumb({
      optionName: 'Color',
      value: {
        name: 'Silver',
        variant: variant('Silver', '5', gold),
        firstSelectableVariant: variant(
          'Silver',
          '4',
          'https://cdn/silver-ring.jpg',
        ),
      },
      selected,
      knownVariants: [
        variant('Gold', '5', `${gold.split('?')[0]}?v=2`),
        variant('Silver', '5', gold),
      ],
    });
    expect(result).toMatchObject({
      url: 'https://cdn/silver-ring.jpg',
      source: 'first-selectable',
    });
  });

  it('keeps the usual order when every candidate image is shared', () => {
    const gold = 'https://cdn/gold-ring.jpg';
    expect(
      materialThumb({
        optionName: 'Color',
        value: {name: 'Silver', variant: variant('Silver', '5', gold)},
        selected,
        knownVariants: [variant('Gold', '5', gold)],
      }),
    ).toMatchObject({url: gold, source: 'matching-variant'});
  });

  it('ignores a variant of another value offered as this value', () => {
    expect(
      materialThumb({
        optionName: 'Color',
        value: {
          name: 'Silver',
          firstSelectableVariant: variant('Gold', '4', 'https://cdn/gold.jpg'),
        },
        selected,
        knownVariants: [],
      }),
    ).toEqual({kind: 'dot'});
  });

  it('falls back to the dot when no image exists', () => {
    expect(
      materialThumb({
        optionName: 'Color',
        value: {name: 'Gold', swatch: {color: '#c9a253'}},
        selected,
        knownVariants: [variant('Gold', '4')],
      }),
    ).toEqual({kind: 'dot'});
  });
});
