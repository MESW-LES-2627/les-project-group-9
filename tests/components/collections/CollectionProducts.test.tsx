import type {ReactNode} from 'react';
import {render, screen, within} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import type {CatalogProduct} from '~/lib/jeweliette-catalog';

vi.mock('react-router', () => ({
  Link: ({
    children,
    to,
    prefetch: _prefetch,
    ...props
  }: {children?: ReactNode; to: string; prefetch?: string}) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  Form: ({children}: {children?: ReactNode}) => <form>{children}</form>,
}));

type PageInfo = {
  hasPreviousPage: boolean;
  hasNextPage: boolean;
  startCursor: string | null;
  endCursor: string | null;
};

// Hydrogen's <Pagination> needs its own router context; the stand-in renders
// the nodes and plain cursor links from `pageInfo`, as the real one does.
vi.mock('@shopify/hydrogen', () => {
  const CartForm = Object.assign(
    ({children}: {children: (fetcher: {state: string}) => ReactNode}) => (
      <form>{children({state: 'idle'})}</form>
    ),
    {ACTIONS: {LinesAdd: 'LinesAdd'}},
  );
  type LinkProps = {children?: ReactNode};
  return {
    CartForm,
    Image: ({alt, loading}: {alt?: string; loading?: string}) => (
      <img alt={alt ?? ''} data-loading={loading} />
    ),
    Pagination: <T,>({
      connection,
      children,
    }: {
      connection: {nodes: T[]; pageInfo: PageInfo};
      children: (props: {
        nodes: T[];
        isLoading: boolean;
        PreviousLink: (props: LinkProps) => ReactNode;
        NextLink: (props: LinkProps) => ReactNode;
      }) => ReactNode;
    }) => (
      <>
        {children({
          nodes: connection.nodes,
          isLoading: false,
          PreviousLink: ({children: label}) =>
            connection.pageInfo.hasPreviousPage ? (
              <a
                href={`?direction=previous&cursor=${connection.pageInfo.startCursor}`}
              >
                {label}
              </a>
            ) : null,
          NextLink: ({children: label}) =>
            connection.pageInfo.hasNextPage ? (
              <a href={`?direction=next&cursor=${connection.pageInfo.endCursor}`}>
                {label}
              </a>
            ) : null,
        })}
      </>
    ),
  };
});

vi.mock('~/components/product/FavoriteButton', () => ({
  FavoriteButton: () => null,
}));

vi.mock('~/lib/profile/useAllergenMatches', () => ({
  useAllergenMatches: () => ({matches: [], loading: false}),
}));

import {CollectionProducts} from '~/components/collections/CollectionProducts';
import {createTranslator, LocaleContext, toAppLocale} from '~/lib/i18n';

const t = createTranslator('en');

const SORT_OPTIONS = [
  {value: 'featured', label: t('catalog.sort.featured')},
  {value: 'newest', label: t('catalog.sort.newest')},
];

function product(index: number): CatalogProduct {
  const handle = `piece-${index}`;
  return {
    id: `gid://shopify/Product/${index}`,
    title: `Piece ${index}`,
    handle,
    featuredImage: {url: `https://example.com/${handle}.jpg`, altText: `Piece ${index}`},
    images: {nodes: []},
    options: [],
    priceRange: {minVariantPrice: {amount: '25.00', currencyCode: 'EUR'}},
  };
}

function renderListing({
  nodes = [product(1), product(2)],
  pageInfo = {},
  selectedFilters = [],
  priceMin = '',
  sort = 'featured',
}: {
  nodes?: CatalogProduct[];
  pageInfo?: Partial<PageInfo>;
  selectedFilters?: string[];
  priceMin?: string;
  sort?: string;
} = {}) {
  return render(
    <LocaleContext.Provider value={toAppLocale({language: 'EN', country: 'US'})}>
      <CollectionProducts
        products={{
          nodes,
          filters: [],
          pageInfo: {
            hasPreviousPage: false,
            hasNextPage: false,
            startCursor: 'start-1',
            endCursor: 'end-1',
            ...pageInfo,
          },
        }}
        paginationKey="key"
        selectedFilters={selectedFilters}
        priceMin={priceMin}
        priceMax=""
        clearHref="/trending"
        sort={sort}
        sortOptions={SORT_OPTIONS}
      />
    </LocaleContext.Provider>,
  );
}

describe('CollectionProducts', () => {
  it('shows a card per product and how many pieces are loaded', () => {
    renderListing();

    const cards = screen.getAllByRole('article');
    expect(cards).toHaveLength(2);
    expect(
      within(cards[0]).getByRole('link', {name: t('product.view', {title: 'Piece 1'})}),
    ).toHaveAttribute('href', '/products/piece-1');
    expect(screen.getByText(t('catalog.piecesLoaded', {count: 2}))).toBeInTheDocument();
    expect(screen.queryByText(t('catalog.noPieces'))).not.toBeInTheDocument();
  });

  it('loads the first eight images eagerly and the rest lazily', () => {
    renderListing({nodes: Array.from({length: 9}, (_, index) => product(index + 1))});

    expect(screen.getByAltText('Piece 8')).toHaveAttribute('data-loading', 'eager');
    expect(screen.getByAltText('Piece 9')).toHaveAttribute('data-loading', 'lazy');
  });

  it('offers the given sort options with the current one selected', () => {
    renderListing({sort: 'newest'});

    expect(screen.getByRole('radio', {name: t('catalog.sort.newest')})).toBeChecked();
    expect(
      screen.getByRole('radio', {name: t('catalog.sort.featured')}),
    ).not.toBeChecked();
    expect(screen.getAllByRole('radio')).toHaveLength(SORT_OPTIONS.length);
  });

  it('keeps the toolbar and explains when the filters match nothing', () => {
    renderListing({nodes: [], selectedFilters: ['{"available":true}']});

    expect(
      screen.getByRole('heading', {level: 2, name: t('catalog.noPieces')}),
    ).toBeInTheDocument();
    expect(screen.getByText(t('catalog.noPiecesHint'))).toBeInTheDocument();
    expect(screen.queryAllByRole('article')).toHaveLength(0);
    expect(screen.getByRole('link', {name: t('filters.clear')})).toHaveAttribute(
      'href',
      '/trending',
    );
    expect(screen.getByRole('radio', {name: t('catalog.sort.featured')})).toBeChecked();
  });

  it('offers to clear a price range', () => {
    renderListing({priceMin: '10'});

    expect(screen.getByRole('link', {name: t('filters.clear')})).toHaveAttribute(
      'href',
      '/trending',
    );
  });

  it('offers no clear link when nothing is filtered', () => {
    renderListing();

    expect(
      screen.queryByRole('link', {name: t('filters.clear')}),
    ).not.toBeInTheDocument();
  });

  it('links to the previous and next pages by cursor', () => {
    renderListing({pageInfo: {hasPreviousPage: true, hasNextPage: true}});

    expect(
      screen.getByRole('link', {name: t('common.loadPrevious')}),
    ).toHaveAttribute('href', '?direction=previous&cursor=start-1');
    expect(screen.getByRole('link', {name: t('common.loadMore')})).toHaveAttribute(
      'href',
      '?direction=next&cursor=end-1',
    );
  });

  it('offers no page links on a single page', () => {
    renderListing();

    expect(
      screen.queryByRole('link', {name: t('common.loadPrevious')}),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', {name: t('common.loadMore')}),
    ).not.toBeInTheDocument();
  });
});
