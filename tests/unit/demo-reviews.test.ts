import {describe, expect, it} from 'vitest';
import {
  demoKey,
  demoRecords,
  demoSetErrors,
  isDemoOnly,
  parseDemoArgs,
  parseManifest,
  summarizeDemo,
  validateDemoProduct,
  type DemoReview,
} from '../../app/lib/ratings/demo-reviews';
import {commentHandle, isOrderGid, ratingHandle} from '../../app/lib/ratings/rating';
import {isDemoRecord, submittedAtTime} from '../../app/lib/ratings/review-model';
import {DEFAULT_REVIEWS_DIR} from '../../scripts/demo-review-script';
import {loadDemoContent} from '../../scripts/seed-demo-reviews';

const REVIEW: DemoReview = {
  number: 7,
  rating: 4,
  language: 'en',
  date: '2026-10-01T10:00:00Z',
  text: 'Lovely present.',
};
const PRODUCT_ID = 'gid://shopify/Product/1';
const errorsFor = (change: Record<string, unknown>) => {
  const result = validateDemoProduct({product: 'ring', reviews: [{...REVIEW, ...change}]});
  return result.ok ? [] : result.errors;
};

describe('validateDemoProduct', () => {
  it('accepts a valid review', () => {
    expect(errorsFor({})).toEqual([]);
  });

  it.each([
    [{number: 0}, 'number'],
    [{number: 1.5}, 'number'],
    [{rating: 0}, 'rating'],
    [{rating: '5'}, 'rating'],
    [{language: 'de'}, 'language'],
    [{date: '2026-10-01'}, 'date'],
    [{date: '2026-13-01T10:00:00Z'}, 'date'],
    [{date: '2026-08-14T23:59:59Z'}, 'date must be from 2026-08-15 to 2026-12-10'],
    [{date: '2026-12-11T00:00:00Z'}, 'date must be from 2026-08-15 to 2026-12-10'],
    [{text: ''}, 'text'],
    [{text: 'a'.repeat(1001)}, 'text'],
    [{text: ' padded '}, 'surrounding spaces'],
  ])('rejects %j', (change, message) => {
    expect(errorsFor(change)).toEqual([expect.stringContaining(message)]);
  });

  it.each(['Hypoallergenic, finally!', 'É impermeável.', 'Plaqué or massif.', 'Real diamonds?', 'It never tarnished.'])(
    'rejects the product claim in "%s"',
    (text) => {
      expect(errorsFor({text})).toEqual([expect.stringContaining('product claim')]);
    },
  );

  it('rejects other shapes', () => {
    for (const value of [null, [], {product: 'Ring!', reviews: [REVIEW]}, {product: 'ring', reviews: []}]) {
      expect(validateDemoProduct(value).ok).toBe(false);
    }
    expect(validateDemoProduct({product: 'ring', reviews: [null]}).ok).toBe(false);
  });
});

describe('demoSetErrors', () => {
  it('finds reused numbers, products and sentences', () => {
    const errors = demoSetErrors([
      {product: 'ring', reviews: [REVIEW]},
      {product: 'watch', reviews: [REVIEW, {...REVIEW, number: 8, text: 'Nice. LOVELY PRESENT!'}]},
      {product: 'ring', reviews: [{...REVIEW, number: 9, text: 'Other.'}]},
    ]);
    expect(errors).toEqual([
      'number 7 is used in ring and watch',
      'reviews 7 and 8 share a sentence',
      'product ring is in two files',
    ]);
  });
});

describe('demo records', () => {
  it('have IDs that cannot match a real customer or order, under the handles of the app', async () => {
    const key = demoKey(7, PRODUCT_ID);
    expect(key).toEqual({customerId: 'demo-customer-0007', orderId: 'demo-order-0007', productId: PRODUCT_ID});
    expect(isOrderGid(key.orderId)).toBe(false);
    expect(isDemoRecord(key)).toBe(true);

    const [rating, comment] = await demoRecords('ring', PRODUCT_ID, REVIEW);
    expect(rating.handle).toBe(await ratingHandle(key));
    expect(comment.handle).toBe(await commentHandle(key));
  });

  it('are recognised for deletion only with both demo IDs', () => {
    const record = (customer: string, order: string) => ({
      id: 'x',
      handle: 'x',
      fields: [
        {key: 'customer_id', value: customer},
        {key: 'order_id', value: order},
      ],
    });
    expect(isDemoOnly(record('demo-customer-0001', 'demo-order-0001'))).toBe(true);
    expect(isDemoOnly(record('demo-customer-0001', 'gid://shopify/Order/1'))).toBe(false);
    expect(isDemoOnly(record('gid://shopify/Customer/1', 'demo-order-0001'))).toBe(false);
    expect(isDemoOnly({id: 'x', handle: 'x', fields: []})).toBe(false);
  });
});

describe('submittedAtTime', () => {
  it('reads a date with or without an offset, the latter as UTC', () => {
    const utc = Date.UTC(2026, 10, 20, 9);
    expect(submittedAtTime('2026-11-20T09:00:00Z')).toBe(utc);
    expect(submittedAtTime('2026-11-20T10:00:00+01:00')).toBe(utc);
    expect(submittedAtTime('2026-11-20T10:00:00+0100')).toBe(utc);
    expect(submittedAtTime('2026-11-20T09:00:00')).toBe(utc);
  });

  it('is NaN for anything that is not a date', () => {
    expect(submittedAtTime('last week')).toBeNaN();
    expect(submittedAtTime('')).toBeNaN();
  });
});

describe('parseManifest', () => {
  const record = {number: 1, product: 'ring', kind: 'rating', handle: `rating-${'a'.repeat(64)}`, id: 'gid://shopify/Metaobject/1'};

  it('accepts its own records and rejects anything else', () => {
    expect(parseManifest({store: 's', records: [record]}, 's').ok).toBe(true);
    for (const change of [{id: 'gid://shopify/Product/1'}, {handle: 'rating-x'}, {kind: 'order'}]) {
      expect(parseManifest({store: 's', records: [{...record, ...change}]}, 's').ok).toBe(false);
    }
    expect(parseManifest({store: 's', records: [null]}, 's').ok).toBe(false);
    expect(parseManifest(null, 's').ok).toBe(false);
  });
});

describe('parseDemoArgs', () => {
  it('is a dry run by default and writes only with the store typed out', () => {
    expect(parseDemoArgs([], 's')).toEqual({ok: true, options: {write: false, undo: false}});
    expect(parseDemoArgs(['--write', '--store=s'], 's')).toEqual({ok: true, options: {write: true, undo: false}});
    expect(parseDemoArgs(['--write'], 's').ok).toBe(false);
    expect(parseDemoArgs(['--write', '--store='], 's').ok).toBe(false);
  });
});

describe('content/reviews', () => {
  it('is valid and has the approved numbers', async () => {
    const products = await loadDemoContent(DEFAULT_REVIEWS_DIR);
    const stars = Object.fromEntries(
      products.map(({product, reviews}) => [product, summarizeDemo(reviews).stars.join('/')]),
    );
    expect(stars).toEqual({
      'crystal-necklace': '15/8/3/1/1',
      'gold-butterfly-earrings': '17/6/2/1/0',
      'aura-bracelet': '5/3/2/1/1',
      'customizable-round-signet-ring': '7/3/1/0/0',
      'teardrop-pave-necklace': '4/3/2/1/0',
      'heart-watch-with-animal-engraving': '3/3/2/1/1',
      'marea-earrings': '6/3/0/0/0',
      'moonlight-eye-bangle': '5/2/0/1/0',
      'turtle-hoop-charm': '4/2/1/0/0',
    });
    const total = summarizeDemo(products.flatMap(({reviews}) => reviews));
    expect(total).toMatchObject({count: 121, languages: {en: 85, pt: 22, fr: 14}});
    expect(total.ties).toBeGreaterThan(2);
  });
});
