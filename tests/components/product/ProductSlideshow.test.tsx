import {act, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, describe, expect, it, vi} from 'vitest';
import type {CatalogProduct} from '~/lib/jeweliette-catalog';

vi.mock('react-router', () => ({
  Link: ({
    children,
    to,
    ...props
  }: React.PropsWithChildren<
    React.AnchorHTMLAttributes<HTMLAnchorElement> & {to?: string}
  >) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('@shopify/hydrogen', () => ({
  Image: ({data, alt}: {data: {url: string}; alt: string}) => (
    <img src={data.url} alt={alt} />
  ),
}));

import {ProductSlideshow} from '~/components/product/ProductSlideshow';

function product(
  id: string,
  title: string,
  productType = 'Jewelry',
): CatalogProduct {
  return {
    id: `gid://shopify/Product/${id}`,
    title,
    handle: title.toLowerCase().replaceAll(' ', '-'),
    productType,
    featuredImage: {
      id: `gid://shopify/ProductImage/${id}`,
      url: `/product-${id}.jpg`,
      altText: title,
    },
    images: {nodes: []},
    options: [],
    priceRange: {
      minVariantPrice: {amount: '10.00', currencyCode: 'EUR'},
    },
  };
}

const products = [
  product('1', 'Piece A'),
  product('2', 'Piece B'),
  product('3', 'Piece C'),
  product('4', 'Piece D'),
];

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('ProductSlideshow', () => {
  it('shows the first best seller with its rank, category and product link', () => {
    render(<ProductSlideshow products={products} />);

    expect(
      screen.getByRole('link', {name: 'View Piece A'}),
    ).toHaveAttribute('href', '/products/piece-a');
    expect(screen.getByText('#1 Best seller · Jewelry')).toBeInTheDocument();
    expect(screen.getByText('01 / 04')).toBeInTheDocument();
    expect(
      screen.getByRole('region', {name: 'Top-selling products'}),
    ).toBeInTheDocument();
  });

  it('moves with the arrows and chooses a slide with the dots', async () => {
    const user = userEvent.setup();
    render(<ProductSlideshow products={products} />);

    await user.click(screen.getByRole('button', {name: 'Next slide'}));
    expect(screen.getByRole('link', {name: 'View Piece B'})).toBeInTheDocument();

    await user.click(screen.getByRole('button', {name: 'Previous slide'}));
    expect(screen.getByRole('link', {name: 'View Piece A'})).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', {name: 'Show slide 3: Piece C'}),
    );
    expect(screen.getByRole('link', {name: 'View Piece C'})).toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: 'Show slide 3: Piece C'}),
    ).toHaveAttribute('aria-current', 'true');
  });

  it('autoplays through the slides every five seconds', async () => {
    vi.useFakeTimers();
    render(<ProductSlideshow products={products} />);

    expect(screen.getByRole('link', {name: 'View Piece A'})).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('link', {name: 'View Piece B'})).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('link', {name: 'View Piece C'})).toBeInTheDocument();
  });

  it('pauses autoplay while focus is inside and resumes when it leaves', async () => {
    vi.useFakeTimers();
    render(<ProductSlideshow products={products} />);

    const next = screen.getByRole('button', {name: 'Next slide'});
    await act(async () => {
      next.focus();
    });

    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('link', {name: 'View Piece A'})).toBeInTheDocument();

    await act(async () => {
      next.blur();
    });
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('link', {name: 'View Piece B'})).toBeInTheDocument();
  });

  it('does not autoplay when reduced motion is requested', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );

    render(<ProductSlideshow products={products} />);

    await act(async () => {
      vi.advanceTimersByTime(10000);
    });

    expect(screen.getByRole('link', {name: 'View Piece A'})).toBeInTheDocument();
  });

  it('does not show controls or autoplay with a single product', async () => {
    vi.useFakeTimers();
    render(<ProductSlideshow products={[products[0]]} />);

    await act(async () => {
      vi.advanceTimersByTime(10000);
    });

    expect(screen.getByRole('link', {name: 'View Piece A'})).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {name: 'Next slide'}),
    ).not.toBeInTheDocument();
  });
});
