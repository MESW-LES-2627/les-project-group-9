import {afterEach, describe, expect, it, vi} from 'vitest';
import {loader, meta} from '../../app/routes/trending';
import {loader as collectionLoader} from '../../app/routes/collections.$handle';
import {toAppLocale, type LocaleCode} from '~/lib/i18n';

type LoaderArgs = Parameters<typeof loader>[0];
type QueryOptions = {variables: Record<string, unknown>};
type LoaderResult = {
  data: {
    status: string;
    collection: {
      handle: string;
      products: {nodes: Array<{id: string}>; pageInfo: unknown};
    } | null;
    sort: string;
  };
  init: {status?: number; headers?: Record<string, string>} | null;
};

const PAGE_INFO = {
  hasPreviousPage: true,
  hasNextPage: true,
  startCursor: 'start-2',
  endCursor: 'end-2',
};

function collection(ids: string[]) {
  return {
    id: 'gid://shopify/Collection/7',
    handle: 'trending',
    title: 'Trending',
    description: 'Pieces we love right now.',
    products: {
      nodes: ids.map((id) => ({id})),
      filters: [],
      pageInfo: PAGE_INFO,
    },
  };
}

function storefrontReturning(result: unknown) {
  const query = vi.fn(async (_query: string, _options: QueryOptions) => {
    if (result instanceof Error) throw result;
    return result;
  });
  return {query, context: {storefront: {query}} as unknown as LoaderArgs['context']};
}

function callLoader(context: LoaderArgs['context'], search = '') {
  return loader({
    request: new Request(`http://localhost/trending${search}`),
    params: {},
    context,
  } as LoaderArgs) as Promise<LoaderResult>;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('/trending loader', () => {
  it('loads the "trending" collection in its admin default order', async () => {
    const {query, context} = storefrontReturning({
      collection: collection(['gid://shopify/Product/2', 'gid://shopify/Product/1']),
    });

    const result = await callLoader(context);

    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][1].variables).toMatchObject({
      handle: 'trending',
      sortKey: 'COLLECTION_DEFAULT',
      reverse: false,
      first: 12,
      endCursor: null,
    });
    expect(result.data.status).toBe('ready');
    expect(result.data.collection?.products.nodes.map((node) => node.id)).toEqual([
      'gid://shopify/Product/2',
      'gid://shopify/Product/1',
    ]);
    expect(result.init?.status).toBe(200);
  });

  it('lets the active language come from the request context', async () => {
    const {query, context} = storefrontReturning({collection: collection(['a'])});

    await callLoader(context);

    expect(query.mock.calls[0][1].variables).not.toHaveProperty('language');
    expect(query.mock.calls[0][1].variables).not.toHaveProperty('country');
  });

  it('continues after the cursor of the last page and returns its page info', async () => {
    const {query, context} = storefrontReturning({collection: collection(['c'])});

    const result = await callLoader(context, '?direction=next&cursor=end-1');

    expect(query.mock.calls[0][1].variables).toMatchObject({
      first: 12,
      endCursor: 'end-1',
    });
    expect(query.mock.calls[0][1].variables).not.toHaveProperty('last');
    expect(result.data.collection?.products.pageInfo).toEqual(PAGE_INFO);
  });

  it('goes back from the cursor of the first loaded page', async () => {
    const {query, context} = storefrontReturning({collection: collection(['a'])});

    await callLoader(context, '?direction=previous&cursor=start-2');

    expect(query.mock.calls[0][1].variables).toMatchObject({
      last: 12,
      startCursor: 'start-2',
    });
  });

  it('applies a toolbar sort but never the personalised order', async () => {
    const {query, context} = storefrontReturning({collection: collection(['a'])});

    const sorted = await callLoader(context, '?sort=price-desc');
    expect(sorted.data.sort).toBe('price-desc');
    expect(query.mock.calls[0][1].variables).toMatchObject({
      sortKey: 'PRICE',
      reverse: true,
    });

    const personalised = await callLoader(context, '?sort=for-you');
    expect(personalised.data.sort).toBe('featured');
    expect(query.mock.calls[1][1].variables).toMatchObject({
      sortKey: 'COLLECTION_DEFAULT',
    });
  });

  it('reports an empty selection', async () => {
    const {context} = storefrontReturning({collection: collection([])});

    const result = await callLoader(context);

    expect(result.data.status).toBe('empty');
    expect(result.init?.status).toBe(200);
  });

  it('keeps the listing when filters match no products', async () => {
    const {context} = storefrontReturning({collection: collection([])});

    const result = await callLoader(
      context,
      `?filter=${encodeURIComponent('{"available":true}')}`,
    );

    expect(result.data.status).toBe('ready');
  });

  it('passes the selected filters and price range to the Trending query', async () => {
    const {query, context} = storefrontReturning({collection: collection(['a'])});
    const filter = '{"productType":"Rings"}';

    const result = await callLoader(
      context,
      `?filter=${encodeURIComponent(filter)}&priceMin=10&priceMax=50`,
    );

    expect(query.mock.calls[0][1].variables).toMatchObject({
      handle: 'trending',
      filters: [{productType: 'Rings'}, {price: {min: 10, max: 50}}],
    });
    expect(result.data).toMatchObject({
      selectedFilters: [filter],
      priceMin: '10',
      priceMax: '50',
    });
  });

  it.each([
    ['a minimum price', '?priceMin=10'],
    ['a maximum price', '?priceMax=50'],
  ])('keeps the listing when %s matches no products', async (_label, search) => {
    const {context} = storefrontReturning({collection: collection([])});

    const result = await callLoader(context, search);

    expect(result.data.status).toBe('ready');
    expect(result.init?.status).toBe(200);
  });

  it('keeps the listing when a later page has no products', async () => {
    const {context} = storefrontReturning({collection: collection([])});

    const result = await callLoader(context, '?direction=next&cursor=end-1');

    expect(result.data.status).toBe('ready');
  });

  it('answers 404 without loading another catalogue when the collection is missing', async () => {
    const {query, context} = storefrontReturning({collection: null});

    const result = await callLoader(context);

    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][1].variables).toMatchObject({handle: 'trending'});
    expect(result.data).toMatchObject({status: 'missing', collection: null});
    expect(result.init?.status).toBe(404);
  });

  it('answers 503 without loading another catalogue when Shopify fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const {query, context} = storefrontReturning(new Error('Storefront down'));

    const result = await callLoader(context);

    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][1].variables).toMatchObject({handle: 'trending'});
    expect(result.data).toMatchObject({status: 'unavailable', collection: null});
    expect(result.init?.status).toBe(503);
    expect(result.init?.headers).toEqual({'Cache-Control': 'no-store'});
    expect(error).toHaveBeenCalled();
  });
});

describe('/collections/trending', () => {
  it('redirects to the dedicated Trending page with the same query', async () => {
    const query = vi.fn();
    let thrown: unknown;
    try {
      await collectionLoader({
        request: new Request('http://localhost/collections/trending?sort=newest'),
        params: {handle: 'trending'},
        context: {storefront: {query}},
      } as never);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).status).toBe(302);
    expect((thrown as Response).headers.get('Location')).toBe(
      '/trending?sort=newest',
    );
    expect(query).not.toHaveBeenCalled();
  });
});

describe('/trending meta', () => {
  const LANGUAGE = {en: 'EN', pt: 'PT_PT', fr: 'FR'} as const;

  function tags(code: LocaleCode, data?: unknown) {
    return meta({
      matches: [
        {
          id: 'root',
          loaderData: {
            locale: toAppLocale({language: LANGUAGE[code], country: 'US'}),
          },
        },
      ],
      data,
    } as never) as Array<{title?: string; name?: string; content?: string}>;
  }

  it('uses the collection title and description from Shopify', () => {
    const result = tags('pt', {collection: collection([])});
    expect(result[0].title).toBe('Trending | Jeweliette');
    expect(result[1]).toEqual({
      name: 'description',
      content: 'Pieces we love right now.',
    });
  });

  it.each([
    ['en', 'Trending | Jeweliette', 'Discover the pieces Jeweliette is highlighting right now.'],
    ['pt', 'Tendências | Jeweliette', 'Descubra as peças que a Jeweliette destaca neste momento.'],
    ['fr', 'Tendances | Jeweliette', 'Découvrez les pièces mises en avant par Jeweliette en ce moment.'],
  ] as const)(
    'falls back to translated text in %s when the collection is unavailable',
    (code, title, description) => {
      const result = tags(code, {collection: null});
      expect(result[0].title).toBe(title);
      expect(result[1].content).toBe(description);
    },
  );
});
