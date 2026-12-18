import type React from 'react';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';
import type {MappedProductOptions} from '@shopify/hydrogen';

const navigate = vi.hoisted(() => vi.fn());

vi.mock('react-router', () => ({
  useNavigate: () => navigate,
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

  it('keeps the review list state when another value is picked (US-061)', async () => {
    window.history.replaceState({}, '', '/?Stone=Emerald&review_rating=4&review_page=2');
    try {
      render(<ProductOptionPicker option={option([optionValue('Emerald'), optionValue('Ruby')])} />);
      await userEvent.click(screen.getByRole('button', {name: 'Ruby'}));
      expect(navigate).toHaveBeenCalledWith(
        '?Stone=Ruby&review_rating=4&review_page=2',
        {replace: true, preventScrollReset: true},
      );
    } finally {
      window.history.replaceState({}, '', '/');
    }
  });
});
