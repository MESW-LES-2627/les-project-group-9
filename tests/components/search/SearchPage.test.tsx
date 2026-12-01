import type {ReactNode} from 'react';
import {fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {createRoutesStub, useLocation} from 'react-router';
import {describe, expect, it, vi} from 'vitest';

// Hydrogen's <Pagination> reads its own router context and Analytics needs a
// provider; neither exists under the stub router.
vi.mock('@shopify/hydrogen', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shopify/hydrogen')>();
  return {
    ...actual,
    Analytics: {SearchView: () => null},
    Pagination: <T,>({
      connection,
      children,
    }: {
      connection: {nodes: T[]};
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
          PreviousLink: ({children: label}) => <a href="?direction=previous">{label}</a>,
          NextLink: ({children: label}) => <a href="?direction=next">{label}</a>,
        })}
      </>
    ),
  };
});

vi.mock('~/components/product/ProductItem', () => ({
  ProductItem: ({product}: {product: {title: string}}) => <p data-testid="product">{product.title}</p>,
}));

import SearchPage, {loader, meta} from '~/routes/search';
import {createTranslator} from '~/lib/i18n';

const t = createTranslator('en');

type LoaderArgs = Parameters<typeof loader>[0];

const STOCK = '{"available":true}';
const GOLD = '{"productMetafield":{"namespace":"custom","key":"metal","value":"gold"}}';

const FILTERS = [
  {
    id: 'filter.v.availability',
    label: 'Availability',
    type: 'LIST',
    values: [
      {id: 'in', label: 'In stock', count: 3, input: STOCK},
      {id: 'out', label: 'Out of stock', count: 1, input: '{"available":false}'},
    ],
  },
  {
    id: 'filter.p.m.custom.metal',
    label: 'Metal',
    type: 'LIST',
    values: [
      {id: 'gold', label: 'Gold', count: 2, input: GOLD},
      {id: 'silver', label: 'Silver', count: 0, input: '{"productMetafield":{"value":"silver"}}'},
    ],
  },
  {
    id: 'filter.v.price',
    label: 'Price',
    type: 'PRICE_RANGE',
    values: [{id: 'price', label: 'Price', count: 0, input: '{"price":{"min":0,"max":100}}'}],
  },
];

function product(id: string) {
  return {
    id,
    title: `Piece ${id}`,
    handle: `piece-${id}`,
    priceRange: {minVariantPrice: {amount: '10.0', currencyCode: 'EUR'}},
  };
}

function searchResult({
  products = [product('1')],
  pages = [] as unknown[],
  articles = [] as unknown[],
} = {}) {
  return {
    products: {
      nodes: products,
      productFilters: FILTERS,
      pageInfo: {hasNextPage: false, hasPreviousPage: false, startCursor: null, endCursor: null},
    },
    pages: {nodes: pages},
    articles: {nodes: articles},
  };
}

function storefront(response: unknown) {
  return {
    query: vi.fn().mockResolvedValue(response),
    i18n: {language: 'EN', country: 'PT'},
  };
}

function callLoader(url: string, response: unknown) {
  const sf = storefront(response);
  const result = loader({
    request: new Request(url),
    context: {storefront: sf},
  } as unknown as LoaderArgs);
  return {result, query: sf.query};
}

describe('search loader', () => {
  it('runs a regular search with filters, pagination and totals', async () => {
    const page = {id: 'p', handle: 'about', title: 'About', trackingParameters: null};
    const {result, query} = callLoader(
      `http://localhost/search?q=%20ring%20&filter=${encodeURIComponent(GOLD)}&priceMin=5`,
      {...searchResult({pages: [page]}), errors: [{message: 'a'}, {message: 'b'}]},
    );
    const data = await result;

    expect(data).toMatchObject({
      type: 'regular',
      term: 'ring',
      error: 'a, b',
      result: {total: 2},
      filterState: {selectedFilters: [GOLD], priceMin: '5', priceMax: ''},
    });
    expect(query.mock.calls[0][1].variables).toMatchObject({
      term: 'ring',
      first: 8,
      language: 'EN',
      country: 'PT',
      filters: [{productMetafield: {namespace: 'custom', key: 'metal', value: 'gold'}}, {price: {min: 5}}],
    });
  });

  it('returns an empty predictive result without querying for an empty term', async () => {
    const {result, query} = callLoader('http://localhost/search?predictive=true&q=%20', {});
    expect(await result).toEqual({
      type: 'predictive',
      term: '',
      result: {total: 0, items: {articles: [], collections: [], products: [], pages: [], queries: []}},
    });
    expect(query).not.toHaveBeenCalled();
  });

  it('counts every predictive result type', async () => {
    const items = {articles: [1], collections: [1, 2], pages: [], products: [1], queries: [1]};
    const {result, query} = callLoader('http://localhost/search?predictive=true&q=ring&limit=5', {
      predictiveSearch: items,
    });
    expect(await result).toEqual({type: 'predictive', term: 'ring', result: {items, total: 5}});
    expect(query.mock.calls[0][1].variables).toEqual({limit: 5, limitScope: 'EACH', term: 'ring'});
  });

  it('leaves the personalization charge product out of search results', async () => {
    const charge = {id: 'charge', tags: ['personalization-addon']};
    const ring = {id: 'ring', tags: []};

    const base = searchResult();
    const regular = await callLoader('http://localhost/search?q=ring', {
      ...base,
      products: {...base.products, nodes: [ring, charge]},
    }).result;
    expect(regular).toMatchObject({result: {total: 1, items: {products: {nodes: [ring]}}}});

    const predictive = await callLoader('http://localhost/search?predictive=true&q=ring', {
      predictiveSearch: {articles: [], collections: [], pages: [], queries: [], products: [ring, charge]},
    }).result;
    expect(predictive).toMatchObject({result: {total: 1, items: {products: [ring]}}});
  });

  it('fails on predictive API errors or missing data', async () => {
    await expect(
      callLoader('http://localhost/search?predictive=true&q=ring', {errors: [{message: 'down'}]}).result,
    ).rejects.toThrow('Shopify API errors: down');
    await expect(
      callLoader('http://localhost/search?predictive=true&q=ring', {predictiveSearch: null}).result,
    ).rejects.toThrow('No predictive search data returned from Shopify API');
  });

  it('has a translated title', () => {
    expect(meta({matches: []} as never)).toEqual([{title: `${t('nav.search')} | Jeweliette`}]);
  });
});

function LocationProbe() {
  return <output data-testid="location">{useLocation().search}</output>;
}

function renderPage(response: unknown, url: string) {
  const Stub = createRoutesStub([
    {
      path: '/search',
      loader: ({request}) => {
        const sf = storefront(response);
        return loader({request, context: {storefront: sf}} as unknown as LoaderArgs);
      },
      Component: () => (
        <>
          <SearchPage />
          <LocationProbe />
        </>
      ),
    },
  ]);
  render(<Stub initialEntries={[url]} />);
}

describe('Search page', () => {
  it('prompts for a term when none is given', async () => {
    renderPage(searchResult(), '/search');

    expect(await screen.findByText(t('search.prompt'))).toBeInTheDocument();
    expect(screen.queryByText(t('filters.clear'))).not.toBeInTheDocument();
  });

  it('shows products, pages, articles and the filters for a term', async () => {
    renderPage(
      searchResult({
        pages: [{id: 'p', handle: 'about', title: 'About us', trackingParameters: 't=1'}],
        articles: [{id: 'a', handle: 'news', title: 'Ring care', trackingParameters: null}],
      }),
      `/search?q=ring&filter=${encodeURIComponent(GOLD)}`,
    );

    expect(await screen.findByRole('heading', {name: t('search.pieces')})).toBeInTheDocument();
    expect(screen.getAllByTestId('product')).toHaveLength(1);
    expect(screen.getByRole('link', {name: 'About us'}).getAttribute('href')).toContain('/pages/about');
    expect(screen.getByRole('link', {name: 'Ring care'}).getAttribute('href')).toContain('/blogs/news');
    expect(screen.getByRole('searchbox', {name: t('search.inputLabel')})).toHaveValue('ring');

    // Filters: app labels, in-stock wording, sold-out values hidden, empty values disabled.
    expect(screen.getByRole('link', {name: t('filters.clear')})).toHaveAttribute('href', '/search?q=ring');
    expect(screen.getByText(t('filters.label.availability'))).toBeInTheDocument();
    expect(screen.getByRole('checkbox', {name: `${t('filters.inStock')} (3)`})).not.toBeChecked();
    expect(screen.queryByText('Out of stock')).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', {name: 'Gold (2)'})).toBeChecked();
    expect(screen.getByRole('checkbox', {name: 'Silver (0)'})).toBeDisabled();
    expect(screen.getByText('EUR')).toBeInTheDocument();
  });

  it('submits the filter form when a checkbox changes', async () => {
    const user = userEvent.setup();
    renderPage(searchResult(), '/search?q=ring');

    await user.click(await screen.findByText(t('filters.label.availability')));
    await user.click(screen.getByRole('checkbox', {name: `${t('filters.inStock')} (3)`}));

    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        `?q=ring&filter=${encodeURIComponent(STOCK).replace(/%20/g, '+')}`,
      ),
    );
  });

  it('keeps one filter panel open at a time and closes panels with Escape', async () => {
    const user = userEvent.setup();
    renderPage(searchResult(), '/search?q=ring');

    const availability = (await screen.findByText(t('filters.label.availability'))).closest(
      'details',
    ) as HTMLDetailsElement;
    const metal = screen.getByText(t('filters.label.metal')).closest('details') as HTMLDetailsElement;

    await user.click(within(availability).getByText(t('filters.label.availability')));
    expect(availability.open).toBe(true);

    await user.click(within(metal).getByText(t('filters.label.metal')));
    expect(metal.open).toBe(true);
    expect(availability.open).toBe(false);

    fireEvent.keyDown(metal, {key: 'Enter'});
    expect(metal.open).toBe(true);
    fireEvent.keyDown(metal, {key: 'Escape'});
    expect(metal.open).toBe(false);
  });

  it('shows the empty state and the API error', async () => {
    renderPage({...searchResult({products: []}), errors: [{message: 'down'}]}, '/search?q=zzz');

    expect(await screen.findByRole('heading', {name: t('search.noResults')})).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(t('search.unavailable'));
  });

  it('explains when filters hide every product but pages still match', async () => {
    renderPage(
      searchResult({products: [], pages: [{id: 'p', handle: 'about', title: 'About', trackingParameters: null}]}),
      '/search?q=about',
    );

    expect(await screen.findByText(t('search.noFilteredProducts'))).toBeInTheDocument();
    expect(screen.queryByRole('heading', {name: t('search.pieces')})).not.toBeInTheDocument();
  });

  it('renders nothing for predictive data', async () => {
    renderPage({predictiveSearch: {articles: [], collections: [], pages: [], products: [], queries: []}}, '/search?predictive=true&q=a');

    await waitFor(() => expect(screen.getByTestId('location')).toBeInTheDocument());
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });
});
