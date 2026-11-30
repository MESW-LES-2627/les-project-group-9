import type React from 'react';
import {render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import type {MappedProductOptions} from '@shopify/hydrogen';

vi.mock('react-router', () => ({
  useNavigate: () => vi.fn(),
  Link: ({
    children,
    ...props
  }: React.PropsWithChildren<
    React.AnchorHTMLAttributes<HTMLAnchorElement>
  >) => <a {...props}>{children}</a>,
}));

import {ProductOptionPicker} from '~/components/product/ProductOptionPicker';

type Value = MappedProductOptions['optionValues'][number];

function optionValue(name: string, swatchImage?: string): Value {
  return {
    name,
    handle: 'ring',
    variantUriQuery: `Stone=${name}`,
    selected: name === 'Emerald',
    available: true,
    exists: true,
    isDifferentProduct: false,
    swatch: swatchImage
      ? {color: null, image: {previewImage: {url: swatchImage}}}
      : null,
  } as unknown as Value;
}

function option(values: Value[]): MappedProductOptions {
  return {name: 'Stone', optionValues: values} as unknown as MappedProductOptions;
}

describe('ProductOptionPicker', () => {
  it('shows a non-colour value with a Shopify swatch as a round picture', () => {
    render(
      <ProductOptionPicker
        option={option([
          optionValue('Emerald', 'https://cdn.example.com/emerald.png'),
          optionValue('Ruby'),
        ])}
      />,
    );

    const emerald = screen.getByRole('button', {name: 'Emerald'});
    expect(emerald).toHaveTextContent('');
    expect(emerald.style.backgroundImage).toContain('emerald.png');
    // A value without a swatch keeps its text button.
    expect(screen.getByRole('button', {name: 'Ruby'})).toHaveTextContent('Ruby');
  });
});
