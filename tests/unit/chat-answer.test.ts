import {describe, expect, it} from 'vitest';
import {
  buildFallbackReply,
  MAX_ANSWER_LENGTH,
  MAX_CONTEXT_PRODUCTS,
  MAX_RESULT_PRODUCTS,
  parseLlmAnswer,
  rankCandidates,
  resolveLlmAnswer,
  toChatProduct,
} from '../../app/lib/chat/answer';
import type {ChatCandidate} from '../../app/lib/chat/types';

function candidate(overrides: Partial<ChatCandidate> = {}): ChatCandidate {
  return {
    id: 'gid://shopify/Product/1',
    title: 'Aura bracelet',
    handle: 'aura-bracelet',
    image: {url: 'https://cdn.example/aura.jpg', altText: 'Aura bracelet'},
    price: {amount: '49.0', currencyCode: 'EUR'},
    priceMax: {amount: '49.0', currencyCode: 'EUR'},
    availableForSale: true,
    description: 'A delicate chain bracelet.',
    productType: 'Bracelet',
    vendor: 'Jeweliette',
    tags: ['gold'],
    options: [{name: 'Metal', values: ['Gold', 'Silver']}],
    ...overrides,
  };
}

/** A candidate that can only match through its title. */
function plainCandidate(title: string) {
  return candidate({
    title,
    description: '',
    productType: '',
    tags: [],
    options: [],
  });
}

describe('toChatProduct', () => {
  it('keeps only the fields needed for a result card', () => {
    expect(toChatProduct(candidate())).toEqual({
      id: 'gid://shopify/Product/1',
      title: 'Aura bracelet',
      handle: 'aura-bracelet',
      image: {url: 'https://cdn.example/aura.jpg', altText: 'Aura bracelet'},
      price: {amount: '49.0', currencyCode: 'EUR'},
      availableForSale: true,
    });
  });
});

describe('rankCandidates', () => {
  it('scores title matches above options/tags and above description', () => {
    const title = candidate({id: 'title', title: 'Gold ring', handle: 'title'});
    const option = candidate({
      id: 'option',
      title: 'Aura ring',
      handle: 'option',
      tags: [],
      description: '',
      options: [{name: 'Metal', values: ['Gold']}],
    });
    const description = candidate({
      id: 'description',
      title: 'Aura ring',
      handle: 'description',
      tags: [],
      options: [],
      description: 'Finished in gold.',
    });

    expect(
      rankCandidates('gold ring', [description, option, title]).map(
        (entry) => entry.id,
      ),
    ).toEqual(['title', 'option', 'description']);
  });

  it('keeps Shopify order for equal scores and drops non-matching products', () => {
    const first = candidate({id: '1', title: 'Aura ring', handle: 'one'});
    const second = candidate({id: '2', title: 'Aura ring', handle: 'two'});
    const unrelated = candidate({
      id: '3',
      title: 'Pearl necklace',
      handle: 'three',
      description: 'A pearl necklace.',
      tags: [],
      options: [],
    });

    expect(rankCandidates('ring', [first, unrelated, second])).toEqual([
      first,
      second,
    ]);
  });

  it('returns nothing for stopwords only, no matches or empty input', () => {
    expect(rankCandidates('what is this', [candidate()])).toEqual([]);
    expect(rankCandidates('amethyst', [candidate()])).toEqual([]);
    expect(rankCandidates('', [candidate()])).toEqual([]);
  });

  it.each([
    ['en', 'Do you have rings?', 'Aura ring'],
    ['pt', 'Têm pulseiras?', 'Pulseira Aura'],
    ['pt (irregular)', 'Têm anéis?', 'Anel Aura'],
    ['fr', 'Avez-vous des bagues ?', 'Bague Aura'],
  ])('finds a singular title from a plural question: %s', (_label, question, title) => {
    const product = plainCandidate(title);
    expect(rankCandidates(question, [product])).toEqual([product]);
  });

  it.each([
    ['ring', 'Aura rings'],
    ['gold', 'Golden hoops'],
  ])('finds "%s" at the start of a longer word: %s', (question, title) => {
    const product = plainCandidate(title);
    expect(rankCandidates(question, [product])).toEqual([product]);
  });

  it.each([
    ['ring', 'Hoop earrings'],
    ['or', 'Corail bracelet'],
    ['or', 'Orchid bracelet'],
  ])('does not match "%s" inside another word: %s', (question, title) => {
    expect(rankCandidates(question, [plainCandidate(title)])).toEqual([]);
  });

  it('caps the context size', () => {
    const products = Array.from({length: 12}, (_, index) =>
      candidate({
        id: `p${index}`,
        title: `Gold ring ${index}`,
        handle: `gold-ring-${index}`,
      }),
    );
    expect(rankCandidates('gold ring', products)).toHaveLength(
      MAX_CONTEXT_PRODUCTS,
    );
  });
});

describe('parseLlmAnswer', () => {
  const valid = {
    answer: 'The Aura bracelet is gold.',
    productHandles: ['aura-bracelet'],
    insufficient: false,
  };

  it('parses valid JSON, trimming the answer and code fences', () => {
    expect(parseLlmAnswer(JSON.stringify(valid))).toEqual(valid);
    expect(
      parseLlmAnswer(`\`\`\`json\n${JSON.stringify(valid)}\n\`\`\``),
    ).toEqual(valid);
  });

  it.each([
    ['not JSON', 'nope'],
    ['array', '[]'],
    ['missing answer', JSON.stringify({productHandles: [], insufficient: true})],
    ['missing handles', JSON.stringify({answer: 'hi', insufficient: true})],
    ['non-string handle', JSON.stringify({answer: 'hi', productHandles: [1], insufficient: false})],
    ['missing insufficient', JSON.stringify({answer: 'hi', productHandles: []})],
    ['answer too long', JSON.stringify({...valid, answer: 'x'.repeat(MAX_ANSWER_LENGTH + 1)})],
  ])('rejects %s', (_label, raw) => {
    expect(parseLlmAnswer(raw)).toBeNull();
  });

  it('bounds the number of handles kept', () => {
    const parsed = parseLlmAnswer(
      JSON.stringify({
        ...valid,
        productHandles: Array.from({length: 30}, (_, index) => `h${index}`),
      }),
    );
    expect(parsed?.productHandles).toHaveLength(20);
  });
});

describe('resolveLlmAnswer', () => {
  const first = candidate({id: '1', handle: 'one', title: 'One ring'});
  const second = candidate({id: '2', handle: 'two', title: 'Two ring'});
  const third = candidate({id: '3', handle: 'three', title: 'Three ring'});
  const fourth = candidate({id: '4', handle: 'four', title: 'Four ring'});
  const candidates = [first, second, third, fourth];

  it('returns trusted product records for supplied handles only, in order', () => {
    const reply = resolveLlmAnswer(
      {
        answer: 'Try these.',
        productHandles: ['two', 'invented', 'one', 'two', 'three', 'four'],
        insufficient: false,
      },
      candidates,
    );

    expect(reply).toEqual({
      kind: 'answer',
      text: 'Try these.',
      products: [second, first, third].map(toChatProduct),
    });
    expect(reply.kind === 'answer' && reply.products).toHaveLength(
      MAX_RESULT_PRODUCTS,
    );
  });

  it.each([
    ['insufficient', {answer: 'No.', productHandles: ['one'], insufficient: true}],
    ['empty answer', {answer: '   ', productHandles: ['one'], insufficient: false}],
    ['no handles', {answer: 'Try these.', productHandles: [], insufficient: false}],
    ['unknown handles', {answer: 'Try these.', productHandles: ['other'], insufficient: false}],
  ])('returns unknown for %s', (_label, parsed) => {
    expect(resolveLlmAnswer(parsed, candidates)).toEqual({kind: 'unknown'});
  });
});

describe('buildFallbackReply', () => {
  it('returns unknown without candidates', () => {
    expect(buildFallbackReply([])).toEqual({kind: 'unknown'});
  });

  it('returns up to three product cards with no model text', () => {
    const products = [candidate({id: '1'}), candidate({id: '2'}), candidate({id: '3'}), candidate({id: '4'})];
    const reply = buildFallbackReply(products);
    expect(reply.kind).toBe('answer');
    if (reply.kind === 'answer') {
      expect(reply.text).toBeNull();
      expect(reply.products.map((product) => product.id)).toEqual(['1', '2', '3']);
    }
  });
});
