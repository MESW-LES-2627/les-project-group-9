import {afterEach, describe, expect, it, vi} from 'vitest';
import {action, loader} from '../../app/routes/api.chat';
import {GEMINI_INTERACTIONS_URL} from '../../app/lib/chat/llm.server';
import {PERSONALIZATION_ADDON_TAG} from '../../app/lib/personalization-addon';

type ActionArgs = Parameters<typeof action>[0];
type Result = Awaited<ReturnType<typeof action>>;

function productNode(overrides: Record<string, unknown> = {}) {
  return {
    id: 'gid://shopify/Product/1',
    title: 'Aura bracelet',
    handle: 'aura-bracelet',
    description: '<p>A delicate gold chain bracelet.</p>',
    productType: 'Bracelet',
    vendor: 'Jeweliette',
    tags: ['gold'],
    availableForSale: true,
    featuredImage: {
      id: 'img1',
      url: 'https://cdn.example/aura.jpg',
      altText: 'Aura bracelet',
      width: 800,
      height: 1000,
    },
    priceRange: {
      minVariantPrice: {amount: '49.0', currencyCode: 'EUR'},
      maxVariantPrice: {amount: '49.0', currencyCode: 'EUR'},
    },
    options: [
      {name: 'Metal', optionValues: [{name: 'Gold'}]},
    ],
    ...overrides,
  };
}

function contextWith({
  nodes = [productNode()],
  env = {},
  language = 'EN',
  country = 'US',
  failQuery = false,
}: {
  nodes?: Array<ReturnType<typeof productNode>>;
  env?: Record<string, string>;
  language?: string;
  country?: string;
  failQuery?: boolean;
} = {}) {
  const query = vi.fn(async (_document: string, options: unknown) => {
    // Echoes the search like a real GraphQL error can, so the log test below
    // proves that error messages stay out of the logs.
    if (failQuery) throw new Error(`storefront down ${JSON.stringify(options)}`);
    return {products: {nodes}};
  });
  const cacheShort = vi.fn(() => 'short-cache');
  const context = {
    env,
    storefront: {
      i18n: {language, country},
      CacheShort: cacheShort,
      query,
    },
  } as unknown as ActionArgs['context'];
  return {context, query, cacheShort};
}

function callAction(
  context: ActionArgs['context'],
  body: unknown,
  {method = 'POST', raw}: {method?: string; raw?: string} = {},
) {
  return action({
    request: new Request('http://localhost/api/chat', {
      method,
      headers: {'Content-Type': 'application/json'},
      body: raw ?? JSON.stringify(body),
    }),
    context,
    params: {},
  } as ActionArgs);
}

function dataOf(result: Result) {
  return (result as {data?: unknown}).data;
}

function initOf(result: Result) {
  return (result as {init?: {status?: number; headers?: Record<string, string>}})
    .init;
}

function geminiResponse(answer: unknown) {
  return new Response(
    JSON.stringify({
      status: 'completed',
      steps: [
        {type: 'thought', content: [{type: 'text', text: 'thinking'}]},
        {
          type: 'model_output',
          content: [{type: 'text', text: JSON.stringify(answer)}],
        },
      ],
    }),
    {status: 200, headers: {'Content-Type': 'application/json'}},
  );
}

describe('POST /api/chat', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('rejects non-POST requests with 405 and no-store headers', async () => {
    const {context} = contextWith();
    // React Router sends GET to the loader and every other method to the action.
    for (const result of [
      loader(),
      await callAction(context, null, {method: 'PUT'}),
    ]) {
      expect(initOf(result)?.status).toBe(405);
      expect(initOf(result)?.headers).toMatchObject({
        Allow: 'POST',
        'Cache-Control': 'private, no-store',
      });
      expect(dataOf(result)).toEqual({error: 'method-not-allowed'});
    }
  });

  it.each([
    ['empty body', '', 'invalid-message'],
    ['invalid JSON', '{', 'invalid-json'],
    ['array body', '[]', 'invalid-message'],
    ['missing message', JSON.stringify({}), 'invalid-message'],
    ['non-string message', JSON.stringify({message: 5}), 'invalid-message'],
    ['blank message', JSON.stringify({message: '   '}), 'invalid-message'],
    [
      'too-long message',
      JSON.stringify({message: 'a'.repeat(301)}),
      'invalid-message',
    ],
    ['oversized body', JSON.stringify({message: 'a', padding: 'x'.repeat(5000)}), 'invalid-message'],
  ])('rejects %s with 400', async (_label, raw, error) => {
    const {context, query} = contextWith();
    const result = await callAction(context, null, {raw});
    expect(initOf(result)?.status).toBe(400);
    expect(dataOf(result)).toEqual({error});
    expect(initOf(result)?.headers).toMatchObject({
      'Cache-Control': 'private, no-store',
    });
    expect(query).not.toHaveBeenCalled();
  });

  it('answers unknown without searching when the message has no search terms', async () => {
    const {context, query} = contextWith();
    const result = await callAction(context, {message: 'what is this?'});

    expect(initOf(result)?.status).toBeUndefined();
    expect(dataOf(result)).toEqual({kind: 'unknown'});
    expect(query).not.toHaveBeenCalled();
    expect(initOf(result)?.headers).toMatchObject({
      'Cache-Control': 'private, no-store',
      Vary: 'Cookie, Accept-Language',
    });
  });

  it('queries Shopify in the active language/country and ranks matches locally', async () => {
    const {context, query, cacheShort} = contextWith({language: 'PT_PT'});
    const result = await callAction(context, {
      message: 'Quero ver a pulseira Aura em ouro',
    });

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('query JewelietteChatProducts'),
      {
        variables: {
          term: 'pulseira aura ouro',
          first: 8,
          country: 'US',
          language: 'PT_PT',
        },
        cache: 'short-cache',
      },
    );
    expect(query.mock.calls[0]![0]).toContain('unavailableProducts: SHOW');
    expect(cacheShort).toHaveBeenCalled();
    expect(dataOf(result)).toEqual({
      kind: 'answer',
      text: null,
      products: [
        {
          id: 'gid://shopify/Product/1',
          title: 'Aura bracelet',
          handle: 'aura-bracelet',
          image: {
            id: 'img1',
            url: 'https://cdn.example/aura.jpg',
            altText: 'Aura bracelet',
            width: 800,
            height: 1000,
          },
          price: {amount: '49.0', currencyCode: 'EUR'},
          availableForSale: true,
        },
      ],
    });
  });

  it('answers best-selling questions from the store best-selling order', async () => {
    const {context, query, cacheShort} = contextWith({
      nodes: [
        productNode({
          id: 'gid://shopify/Product/10',
          title: 'Aura bracelet',
          handle: 'aura-bracelet',
        }),
        productNode({
          id: 'gid://shopify/Product/11',
          title: 'Moonlight bangle',
          handle: 'moonlight-bangle',
        }),
      ],
    });

    const result = await callAction(context, {
      message: "what's the top selling item?",
    });

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('query JewelietteBestSellingChatProducts'),
      {
        variables: {
          first: 8,
          productQuery: 'tag_not:personalization-addon',
          country: 'US',
          language: 'EN',
        },
        cache: 'short-cache',
      },
    );
    expect(query.mock.calls[0]![0]).toContain('sortKey: BEST_SELLING');
    expect(cacheShort).toHaveBeenCalled();
    expect(dataOf(result)).toMatchObject({
      kind: 'answer',
      text: null,
      products: [
        {handle: 'aura-bracelet', title: 'Aura bracelet'},
        {handle: 'moonlight-bangle', title: 'Moonlight bangle'},
      ],
    });
  });

  it('sends best-selling rank context to Gemini and returns its top pick', async () => {
    const fetchMock = vi.fn(async () =>
      geminiResponse({
        answer: 'The Aura bracelet is our top selling item.',
        productHandles: ['aura-bracelet'],
        insufficient: false,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const {context} = contextWith({
      nodes: [
        productNode({id: 'gid://shopify/Product/10', handle: 'aura-bracelet'}),
        productNode({
          id: 'gid://shopify/Product/11',
          title: 'Moonlight bangle',
          handle: 'moonlight-bangle',
        }),
      ],
      env: {CHAT_LLM_API_KEY: 'key'},
    });

    const result = await callAction(context, {
      message: "what's the top selling item?",
    });

    expect(dataOf(result)).toMatchObject({
      kind: 'answer',
      text: 'The Aura bracelet is our top selling item.',
      products: [{handle: 'aura-bracelet'}],
    });
    const [url, init] = (fetchMock as unknown as {
      mock: {calls: Array<[string, RequestInit]>};
    }).mock.calls[0]!;
    expect(url).toBe(GEMINI_INTERACTIONS_URL);
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    const input = JSON.parse(String(body.input)) as {
      bestSelling: boolean;
      products: Array<{bestSellerRank: number; handle: string}>;
    };
    expect(input.bestSelling).toBe(true);
    expect(input.products).toMatchObject([
      {bestSellerRank: 1, handle: 'aura-bracelet'},
      {bestSellerRank: 2, handle: 'moonlight-bangle'},
    ]);
  });

  it('sends at most six best sellers to Gemini, without the personalization charge', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      geminiResponse({answer: '', productHandles: [], insufficient: true}),
    );
    vi.stubGlobal('fetch', fetchMock);
    const {context} = contextWith({
      nodes: [
        productNode({handle: 'charge', tags: [PERSONALIZATION_ADDON_TAG]}),
        ...Array.from({length: 7}, (_, index) =>
          productNode({handle: `piece-${index + 1}`}),
        ),
      ],
      env: {CHAT_LLM_API_KEY: 'key'},
    });

    await callAction(context, {message: 'best sellers'});

    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]?.body)) as {
      input: string;
    };
    const {products} = JSON.parse(body.input) as {
      products: Array<{handle: string}>;
    };
    expect(products.map((product) => product.handle)).toEqual([
      'piece-1',
      'piece-2',
      'piece-3',
      'piece-4',
      'piece-5',
      'piece-6',
    ]);
  });

  it('returns a null image for a product without a photo', async () => {
    const {context} = contextWith({
      nodes: [productNode({featuredImage: undefined})],
    });
    const result = await callAction(context, {message: 'Aura bracelet'});
    expect(dataOf(result)).toMatchObject({
      kind: 'answer',
      products: [{handle: 'aura-bracelet', image: null}],
    });
  });

  it('drops the personalization charge product and fuzzy non-matches', async () => {
    const addon = productNode({
      id: 'gid://shopify/Product/2',
      title: 'Gold personalization',
      handle: 'personalization',
      tags: [PERSONALIZATION_ADDON_TAG],
    });
    const unrelated = productNode({
      id: 'gid://shopify/Product/3',
      title: 'Pearl necklace',
      handle: 'pearl-necklace',
      description: 'A pearl necklace.',
      tags: [],
      options: [],
    });
    const {context} = contextWith({nodes: [addon, unrelated]});
    const result = await callAction(context, {
      message: 'gold hoop earrings',
    });
    expect(dataOf(result)).toEqual({kind: 'unknown'});
  });

  it('uses Gemini when configured and maps only supplied handles to trusted products', async () => {
    const fetchMock = vi.fn(async () =>
      geminiResponse({
        answer: 'Yes, the Aura bracelet is gold.',
        productHandles: ['aura-bracelet', 'fake-handle', 'aura-bracelet'],
        insufficient: false,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const {context} = contextWith({
      env: {
        CHAT_LLM_PROVIDER: 'gemini',
        CHAT_LLM_API_KEY: 'secret-key',
        CHAT_LLM_MODEL: 'gemini-test-model',
      },
    });

    const result = await callAction(context, {
      message: 'Is the Aura bracelet gold?',
    });

    expect(dataOf(result)).toEqual({
      kind: 'answer',
      text: 'Yes, the Aura bracelet is gold.',
      products: [
        {
          id: 'gid://shopify/Product/1',
          title: 'Aura bracelet',
          handle: 'aura-bracelet',
          image: {
            id: 'img1',
            url: 'https://cdn.example/aura.jpg',
            altText: 'Aura bracelet',
            width: 800,
            height: 1000,
          },
          price: {amount: '49.0', currencyCode: 'EUR'},
          availableForSale: true,
        },
      ],
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = (fetchMock as unknown as {mock: {calls: Array<[string, RequestInit]>}}).mock.calls[0]!;
    expect(url).toBe(GEMINI_INTERACTIONS_URL);
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(
      'secret-key',
    );
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.model).toBe('gemini-test-model');
    expect(body.store).toBe(false);
    expect(body.system_instruction).toContain('ONLY the product records');
    expect(JSON.parse(String(body.input))).toMatchObject({
      locale: 'en-US',
      question: 'Is the Aura bracelet gold?',
      products: [
        {
          handle: 'aura-bracelet',
          title: 'Aura bracelet',
          options: [{name: 'Metal', values: ['Gold']}],
        },
      ],
    });
    expect(JSON.stringify(body)).not.toContain('personalization-addon');
  });

  it.each([
    ['EN', 'en-US'],
    ['PT_PT', 'pt-PT'],
    ['FR', 'fr-FR'],
  ])('asks Gemini to reply in the active language: %s', async (language, tag) => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      geminiResponse({answer: '', productHandles: [], insufficient: true}),
    );
    vi.stubGlobal('fetch', fetchMock);
    const {context} = contextWith({language, env: {CHAT_LLM_API_KEY: 'key'}});

    await callAction(context, {message: 'Aura bracelet'});

    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]?.body)) as {
      input: string;
    };
    expect(JSON.parse(body.input)).toMatchObject({locale: tag});
  });

  it('returns unknown when Gemini says the supplied products are insufficient', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        geminiResponse({
          answer: 'I cannot help with that.',
          productHandles: [],
          insufficient: true,
        }),
      ),
    );
    const {context} = contextWith({
      env: {CHAT_LLM_API_KEY: 'key'},
    });
    const result = await callAction(context, {
      message: 'Is the Aura bracelet gold?',
    });
    expect(dataOf(result)).toEqual({kind: 'unknown'});
  });

  it('returns unknown when Gemini cites only unknown handles', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        geminiResponse({
          answer: 'Buy the invented ring.',
          productHandles: ['invented-ring'],
          insufficient: false,
        }),
      ),
    );
    const {context} = contextWith({env: {CHAT_LLM_API_KEY: 'key'}});
    const result = await callAction(context, {
      message: 'Is the Aura bracelet gold?',
    });
    expect(dataOf(result)).toEqual({kind: 'unknown'});
  });

  it.each([
    ['invalid JSON text', () => new Response(JSON.stringify({steps: [{type: 'model_output', content: [{type: 'text', text: 'not json'}]}]}), {status: 200})],
    ['missing fields', () => geminiResponse({answer: 'Yes', insufficient: false})],
    ['HTTP 429', () => new Response('{}', {status: 429})],
    ['network error', () => Promise.reject(new TypeError('network'))],
  ])('falls back to deterministic products on LLM %s', async (_label, reply) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(reply));
    const {context} = contextWith({env: {CHAT_LLM_API_KEY: 'key'}});
    const result = await callAction(context, {
      message: 'Is the Aura bracelet gold?',
    });
    expect(dataOf(result)).toMatchObject({
      kind: 'answer',
      text: null,
      products: [{handle: 'aura-bracelet'}],
    });
  });

  it('returns 503 when the catalog query fails and logs no question text', async () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const {context} = contextWith({failQuery: true});
    const result = await callAction(context, {
      message: 'Tell me about the secret query',
    });

    expect(initOf(result)?.status).toBe(503);
    expect(dataOf(result)).toEqual({error: 'unavailable'});
    expect(initOf(result)?.headers).toMatchObject({
      'Cache-Control': 'private, no-store',
    });
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain('secret query');
  });
});
