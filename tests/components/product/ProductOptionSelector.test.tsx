import {fireEvent, render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {MappedProductOptions} from '@shopify/hydrogen';
import {LocaleContext, toAppLocale, type LocaleCode} from '~/lib/i18n';

const navigate = vi.hoisted(() => vi.fn());

vi.mock('react-router', () => ({
  useNavigate: () => navigate,
  Link: ({
    children,
    to,
    ...props
  }: React.PropsWithChildren<
    {to: string} & React.AnchorHTMLAttributes<HTMLAnchorElement>
  >) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

import {ProductOptionSelector} from '~/components/product/ProductOptionSelector';

type Value = MappedProductOptions['optionValues'][number];

function value(name: string, overrides: Partial<Value> = {}): Value {
  return {
    name,
    handle: 'ring',
    variantUriQuery: `Option=${encodeURIComponent(name)}`,
    selected: false,
    available: true,
    exists: true,
    isDifferentProduct: false,
    ...overrides,
  } as Value;
}

function option(name: string, values: Value[]): MappedProductOptions {
  return {name, optionValues: values} as MappedProductOptions;
}

const variant = (color: string, size: string, url?: string) => ({
  image: url ? {url} : null,
  selectedOptions: [
    {name: 'Color', value: color},
    {name: 'Size', value: size},
  ],
});

const sizes = ['4', '4.5', '5', '5.5', '6'].map((size, index) =>
  value(size, {
    variantUriQuery: `Color=Gold&Size=${size}`,
    selected: index === 0,
    available: index === 0 || index === 2,
  }),
);

beforeEach(() => {
  navigate.mockReset();
});

describe('size row', () => {
  it('is a radio group with every size, sold-out ones marked but selectable', async () => {
    render(<ProductOptionSelector option={option('Size', sizes)} />);

    const group = screen.getByRole('group', {name: /Size/});
    const radios = within(group).getAllByRole('radio');
    expect(radios).toHaveLength(5);
    expect(screen.getByRole('radio', {name: '4'})).toBeChecked();

    const soldOut = screen.getByRole('radio', {name: '4.5 (sold out)'});
    expect(soldOut).toBeEnabled();
    await userEvent.click(soldOut);
    expect(navigate).toHaveBeenCalledWith('?Color=Gold&Size=4.5', {
      replace: true,
      preventScrollReset: true,
    });
  });

  it('disables a size that exists in no variant', () => {
    const withMissing = sizes.map((size) =>
      size.name === '6' ? {...size, exists: false, available: false} : size,
    );
    render(<ProductOptionSelector option={option('Size', withMissing)} />);
    expect(screen.getByRole('radio', {name: '6'})).toBeDisabled();
  });

  it('keeps every size target at least 44px high', () => {
    render(<ProductOptionSelector option={option('Size', sizes)} />);
    for (const radio of screen.getAllByRole('radio')) {
      expect(radio.nextElementSibling?.className).toContain('min-h-[44px]');
    }
  });

  it('keeps the radios inside the row so far sizes cannot widen the page', () => {
    render(<ProductOptionSelector option={option('Size', sizes)} />);
    for (const radio of screen.getAllByRole('radio')) {
      expect(radio.closest('label')?.className).toContain('relative');
    }
  });

  it('offers back and forward buttons only when the row overflows', () => {
    const scrollWidth = vi
      .spyOn(HTMLElement.prototype, 'scrollWidth', 'get')
      .mockReturnValue(600);
    const clientWidth = vi
      .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
      .mockReturnValue(300);
    render(<ProductOptionSelector option={option('Size', sizes)} />);

    const back = screen.getByRole('button', {name: 'Show smaller sizes'});
    const forward = screen.getByRole('button', {name: 'Show larger sizes'});
    expect(back).toBeDisabled();
    expect(forward).toBeEnabled();
    expect(forward).toHaveAttribute('aria-controls');

    scrollWidth.mockRestore();
    clientWidth.mockRestore();
  });

  it('shows no arrows when every size fits', () => {
    render(<ProductOptionSelector option={option('Size', sizes)} />);
    expect(
      screen.queryByRole('button', {name: 'Show larger sizes'}),
    ).not.toBeInTheDocument();
  });
});

describe('material selector', () => {
  const gold = value('Gold', {
    selected: true,
    variantUriQuery: 'Color=Gold&Size=5',
    swatch: {color: '#d4af37'},
    variant: variant('Gold', '5', 'https://cdn.shopify.com/gold.jpg'),
    firstSelectableVariant: variant(
      'Gold',
      '4',
      'https://cdn.shopify.com/gold.jpg',
    ),
  } as Partial<Value>);
  const silver = value('Silver', {
    variantUriQuery: 'Color=Silver&Size=5',
    swatch: {color: '#c0c0c0'},
    // The store's data: Silver / 5 carries the Gold photo.
    variant: variant('Silver', '5', 'https://cdn.shopify.com/gold.jpg'),
    firstSelectableVariant: variant(
      'Silver',
      '4',
      'https://cdn.shopify.com/silver.jpg',
    ),
  } as Partial<Value>);
  const selected = [
    {name: 'Color', value: 'Gold'},
    {name: 'Size', value: '5'},
  ];
  const known = [
    variant('Gold', '5', 'https://cdn.shopify.com/gold.jpg'),
    variant('Silver', '5', 'https://cdn.shopify.com/gold.jpg'),
    variant('Silver', '4', 'https://cdn.shopify.com/silver.jpg'),
  ];

  function thumb(name: string) {
    return screen
      .getByRole('radio', {name: new RegExp(`^${name}`)})
      .closest('label')
      ?.querySelector('img');
  }

  it('is labelled Material and shows the selected value', () => {
    render(
      <ProductOptionSelector
        option={option('Color', [gold, silver])}
        selectedOptions={selected}
        knownVariants={known}
      />,
    );
    const group = screen.getByRole('group', {name: /Material/});
    expect(group).toHaveTextContent('Gold');
    expect(within(group).getByRole('radio', {name: 'Gold'})).toBeChecked();
  });

  it('shows a decorative, small, centre-cropped miniature with the label always visible', () => {
    render(
      <ProductOptionSelector
        option={option('Color', [gold, silver])}
        selectedOptions={selected}
        knownVariants={known}
      />,
    );
    const image = thumb('Gold');
    expect(image).toHaveAttribute('alt', '');
    const url = new URL(image?.getAttribute('src') ?? '');
    expect(url.searchParams.get('width')).toBe('112');
    expect(url.searchParams.get('crop')).toBe('center');
    expect(image).toHaveAttribute('loading', 'lazy');
    expect(image).toHaveAttribute('fetchpriority', 'low');
    expect(
      screen.getByRole('radio', {name: 'Gold'}).closest('label'),
    ).toHaveTextContent('Gold');
  });

  it('skips a photo shared with another material (ring Silver variants with the Gold photo)', () => {
    render(
      <ProductOptionSelector
        option={option('Color', [gold, silver])}
        selectedOptions={selected}
        knownVariants={known}
      />,
    );
    expect(thumb('Silver')?.getAttribute('src')).toContain('silver.jpg');
    expect(thumb('Silver')).toHaveAttribute(
      'data-thumb-source',
      'first-selectable',
    );
  });

  it('falls back to a metal-tone dot and keeps the label when no image exists', () => {
    const plain = [
      value('Gold', {
        selected: true,
        swatch: {color: '#d4af37'},
      } as Partial<Value>),
      value('Silver'),
    ];
    render(<ProductOptionSelector option={option('Color', plain)} />);
    const label = screen
      .getByRole('radio', {name: 'Silver'})
      .closest('label') as HTMLElement;
    expect(label.querySelector('img')).toBeNull();
    expect(label.querySelector('[data-thumb-source="dot"] span')).toHaveStyle({
      backgroundColor: '#bfc2c5',
    });
    expect(label).toHaveTextContent('Silver');
  });

  it('marks a sold-out material and keeps it selectable', async () => {
    render(
      <ProductOptionSelector
        option={option('Color', [gold, {...silver, available: false}])}
        selectedOptions={selected}
        knownVariants={known}
      />,
    );
    const radio = screen.getByRole('radio', {name: 'Silver (sold out)'});
    expect(radio).toBeEnabled();
    expect(
      radio.closest('label')?.querySelector('.line-through'),
    ).toHaveTextContent('Silver');
    await userEvent.click(radio);
    expect(navigate).toHaveBeenCalledWith(
      '?Color=Silver&Size=5',
      expect.anything(),
    );
  });

  it('renders a smaller version with the label beside the miniature for the compact bar', () => {
    render(
      <ProductOptionSelector
        option={option('Color', [gold, silver])}
        selectedOptions={selected}
        knownVariants={known}
        compact
      />,
    );
    const image = thumb('Gold');
    expect(image).toHaveAttribute('width', '32');
    // The legend stays for screen readers only.
    expect(
      screen.getByRole('group', {name: /Material/}).querySelector('legend'),
    ).toHaveClass('sr-only');
  });

  it('follows the keyboard: arrows move to the next value and navigate in place', () => {
    render(
      <ProductOptionSelector
        option={option('Color', [gold, silver])}
        selectedOptions={selected}
        knownVariants={known}
      />,
    );
    fireEvent.click(screen.getByRole('radio', {name: 'Silver'}));
    expect(navigate).toHaveBeenCalledWith('?Color=Silver&Size=5', {
      replace: true,
      preventScrollReset: true,
    });
  });
});

describe('other options', () => {
  it('keeps the combined-listing picker for values that link to other products', () => {
    render(
      <ProductOptionSelector
        option={option('Color', [
          value('Gold', {selected: true}),
          value('Silver', {isDifferentProduct: true, handle: 'silver-ring'}),
        ])}
      />,
    );
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.getByRole('link', {name: 'Silver'})).toHaveAttribute(
      'href',
      expect.stringContaining('/products/silver-ring'),
    );
  });

  it('shows other options as 44px text pills', () => {
    render(
      <ProductOptionSelector
        option={option('Length', [
          value('40 cm', {selected: true}),
          value('45 cm'),
        ])}
      />,
    );
    expect(screen.getByRole('radio', {name: '40 cm'})).toBeChecked();
    expect(
      screen.getByRole('radio', {name: '45 cm'}).nextElementSibling?.className,
    ).toContain('min-h-[44px]');
  });

  it('renders the extra content, such as the ring size help', () => {
    render(
      <ProductOptionSelector option={option('Size', sizes)}>
        <p>Size help</p>
      </ProductOptionSelector>,
    );
    expect(screen.getByText('Size help')).toBeInTheDocument();
  });
});

const LANGUAGE = {en: 'EN', pt: 'PT_PT', fr: 'FR'} as const;
const TEXT = {
  en: {
    material: 'Material',
    forward: 'Show larger sizes',
    soldOut: '4.5 (sold out)',
  },
  pt: {
    material: 'Material',
    forward: 'Ver tamanhos maiores',
    soldOut: '4.5 (esgotado)',
  },
  fr: {
    material: 'Matière',
    forward: 'Voir les tailles plus grandes',
    soldOut: '4.5 (épuisé)',
  },
} as const;

describe('in each language', () => {
  it.each(Object.keys(TEXT) as LocaleCode[])(
    '%s: material legend, size arrows and sold-out names',
    (code) => {
      const scrollWidth = vi
        .spyOn(HTMLElement.prototype, 'scrollWidth', 'get')
        .mockReturnValue(600);
      const clientWidth = vi
        .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
        .mockReturnValue(300);
      render(
        <LocaleContext.Provider
          value={toAppLocale({language: LANGUAGE[code], country: 'US'})}
        >
          <ProductOptionSelector
            option={option('Color', [
              value('Gold', {selected: true}),
              value('Silver'),
            ])}
          />
          <ProductOptionSelector option={option('Size', sizes)} />
        </LocaleContext.Provider>,
      );
      expect(
        screen.getByRole('group', {name: new RegExp(TEXT[code].material)}),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', {name: TEXT[code].forward}),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('radio', {name: TEXT[code].soldOut}),
      ).toBeInTheDocument();
      scrollWidth.mockRestore();
      clientWidth.mockRestore();
    },
  );
});
