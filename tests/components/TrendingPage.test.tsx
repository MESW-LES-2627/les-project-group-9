import type {ReactNode} from 'react';
import {render, screen, within} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {CatalogProduct} from '~/lib/jeweliette-catalog';

const mocks = vi.hoisted(() => ({loaderData: {} as unknown}));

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
  useLoaderData: () => mocks.loaderData,
  data: (value: unknown) => value,
}));

// Hydrogen's <Pagination> reads its own router context, which these mocks do
// not provide; the stand-in renders the page's nodes and plain cursor links.
vi.mock('@shopify/hydrogen', () => {
  const CartForm = Object.assign(
    ({children}: {children: (fetcher: {state: string}) => ReactNode}) => (
      <form>{children({state: 'idle'})}</form>
    ),
    {ACTIONS: {LinesAdd: 'LinesAdd'}},
  );
  return {
    CartForm,
    Image: ({alt}: {alt?: string}) => <img alt={alt ?? ''} />,
    Analytics: {CollectionView: () => null},
    getPaginationVariables: () => ({}),
    Pagination: <T,>({
      connection,
      children,
    }: {
      connection: {
        nodes: T[];
        pageInfo: {hasNextPage: boolean; endCursor: string | null};
      };
      children: (props: {
        nodes: T[];
        isLoading: boolean;
        PreviousLink: (props: {children?: ReactNode}) => ReactNode;
        NextLink: (props: {children?: ReactNode}) => ReactNode;
      }) => ReactNode;
    }) => (
      <>
        {children({
          nodes: connection.nodes,
          isLoading: false,
          PreviousLink: () => null,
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

import TrendingPage from '~/routes/trending';
import {createTranslator, LocaleContext, toAppLocale, type LocaleCode} from '~/lib/i18n';

const LANGUAGE = {en: 'EN', pt: 'PT_PT', fr: 'FR'} as const;

function product(handle: string, title: string): CatalogProduct {
  return {
    id: `gid://shopify/Product/${handle}`,
    title,
    handle,
    featuredImage: {url: `https://example.com/${handle}.jpg`, altText: title},
    images: {nodes: []},
    options: [],
    priceRange: {minVariantPrice: {amount: '25.00', currencyCode: 'EUR'}},
  };
}

function loaderData(
  status: string,
  nodes: CatalogProduct[] = [],
  hasNextPage = false,
) {
  return {
    status,
    sort: 'featured',
    selectedFilters: [],
    priceMin: '',
    priceMax: '',
    collection:
      status === 'ready' || status === 'empty'
        ? {
            id: 'gid://shopify/Collection/7',
            handle: 'trending',
            title: 'Trending now',
            description: 'Pieces we love right now.',
            products: {
              nodes,
              filters: [],
              pageInfo: {
                hasPreviousPage: false,
                hasNextPage,
                startCursor: 'start-1',
                endCursor: 'end-1',
              },
            },
          }
        : null,
  };
}

function renderPage(code: LocaleCode = 'en') {
  return render(
    <LocaleContext.Provider
      value={toAppLocale({language: LANGUAGE[code], country: 'US'})}
    >
      <TrendingPage />
    </LocaleContext.Provider>,
  );
}

beforeEach(() => {
  mocks.loaderData = {};
});

describe('Trending page', () => {
  const t = createTranslator('en');

  it('shows the Shopify selection as product cards linking to their pages', () => {
    mocks.loaderData = loaderData('ready', [
      product('pearl-drop', 'Pearl drop'),
      product('gold-hoop', 'Gold hoop'),
    ]);
    renderPage();

    expect(
      screen.getByRole('heading', {level: 1, name: 'Trending now'}),
    ).toBeInTheDocument();
    expect(screen.getByText('Pieces we love right now.')).toBeInTheDocument();
    expect(screen.getByText(t('trending.eyebrow'))).toBeInTheDocument();

    const cards = screen.getAllByRole('article');
    expect(cards).toHaveLength(2);
    expect(
      within(cards[0]).getByRole('link', {
        name: t('product.view', {title: 'Pearl drop'}),
      }),
    ).toHaveAttribute('href', '/products/pearl-drop');
    expect(
      within(cards[1]).getByRole('link', {
        name: t('product.view', {title: 'Gold hoop'}),
      }),
    ).toHaveAttribute('href', '/products/gold-hoop');
    expect(screen.getByText(t('catalog.piecesLoaded', {count: 2}))).toBeInTheDocument();
  });

  it('offers the collection sorts except the personalised one', () => {
    mocks.loaderData = loaderData('ready', [product('a', 'A')]);
    renderPage();

    expect(screen.getByRole('radio', {name: t('catalog.sort.featured')})).toBeChecked();
    expect(
      screen.queryByRole('radio', {name: t('catalog.sort.forYou')}),
    ).not.toBeInTheDocument();
  });

  it('links to the next page with the cursor of the last product', () => {
    mocks.loaderData = loaderData('ready', [product('a', 'A')], true);
    renderPage();

    expect(screen.getByRole('link', {name: t('common.loadMore')})).toHaveAttribute(
      'href',
      '?direction=next&cursor=end-1',
    );
  });

  it('shows an empty state instead of other products', () => {
    mocks.loaderData = loaderData('empty');
    renderPage();

    const state = screen.getByRole('status');
    expect(
      within(state).getByRole('heading', {name: t('trending.empty.title')}),
    ).toBeInTheDocument();
    expect(screen.queryAllByRole('article')).toHaveLength(0);
    expect(
      screen.queryByRole('link', {name: t('trending.retry')}),
    ).not.toBeInTheDocument();
    expect(
      within(state).getByRole('link', {name: t('trending.browseCollections')}),
    ).toHaveAttribute('href', '/collections');
    // The empty state replaces the whole listing, toolbar included.
    expect(
      screen.queryByRole('radio', {name: t('catalog.sort.featured')}),
    ).not.toBeInTheDocument();
  });

  it('explains when the store has no Trending collection', () => {
    mocks.loaderData = loaderData('missing');
    renderPage();

    expect(
      screen.getByRole('heading', {level: 1, name: t('menu.trending')}),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('status')).getByRole('heading', {
        name: t('trending.missing.title'),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', {name: t('trending.browseCollections')}),
    ).toHaveAttribute('href', '/collections');
    expect(screen.queryAllByRole('article')).toHaveLength(0);
    // Retrying cannot create a collection, so only the error state offers it.
    expect(
      screen.queryByRole('link', {name: t('trending.retry')}),
    ).not.toBeInTheDocument();
  });

  it('shows an error state with a retry link when Shopify is unavailable', () => {
    mocks.loaderData = loaderData('unavailable');
    renderPage();

    const alert = screen.getByRole('alert');
    expect(
      within(alert).getByRole('heading', {name: t('trending.unavailable.title')}),
    ).toBeInTheDocument();
    expect(within(alert).getByRole('link', {name: t('trending.retry')})).toHaveAttribute(
      'href',
      '/trending',
    );
    expect(screen.queryAllByRole('article')).toHaveLength(0);
  });

  it.each([
    ['pt', 'Tendências', 'Seleção do momento', 'Não foi possível carregar as tendências.'],
    ['fr', 'Tendances', 'La sélection du moment', 'Impossible de charger les tendances.'],
  ] as const)(
    'translates the interface into %s',
    (code, heading, eyebrow, error) => {
      mocks.loaderData = loaderData('unavailable');
      renderPage(code);

      expect(screen.getByRole('heading', {level: 1, name: heading})).toBeInTheDocument();
      expect(screen.getByText(eyebrow)).toBeInTheDocument();
      expect(screen.getByRole('heading', {level: 2, name: error})).toBeInTheDocument();
    },
  );
});
