import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {createWithCache, InMemoryCache} from '@shopify/hydrogen';
import {createAdminClient, productFieldQuery} from '~/lib/ratings/admin-client.server';
import {createCommentStore, MAX_COMMENT_PAGES} from '~/lib/ratings/comment-store.server';
import {loadProductReviews} from '~/lib/ratings/product-reviews.server';
import {commentHandle} from '~/lib/ratings/rating';
import {parseReviewQuery, REVIEWS_PER_PAGE} from '~/lib/ratings/review-listing';
import {
  createRatingStore,
  listProductRatingValues,
  MAX_RATING_PAGES,
} from '~/lib/ratings/rating-store.server';
import {filledStars, summarizeRatings} from '~/lib/ratings/reviews';
import {formatNumber} from '~/lib/i18n';
import {
  ADMIN_ENV,
  CUSTOMER_A,
  CUSTOMER_B,
  fakeAdminApi,
  PRODUCT_A,
  PRODUCT_B,
  workersStrictFetch,
} from './support/ratings-fakes';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('summarizeRatings', () => {
  it('has no average and a zero count without ratings', () => {
    expect(summarizeRatings([])).toEqual({average: null, count: 0});
  });

  it('averages every rating to one decimal', () => {
    expect(summarizeRatings([5])).toEqual({average: 5, count: 1});
    expect(summarizeRatings([5, 4, 4])).toEqual({average: 4.3, count: 3});
    expect(summarizeRatings([1, 2])).toEqual({average: 1.5, count: 2});
    expect(summarizeRatings([5, 5, 4])).toEqual({average: 4.7, count: 3});
  });

  it('ignores values outside 1–5', () => {
    expect(summarizeRatings([5, 0, 6, 2.5, Number.NaN])).toEqual({average: 5, count: 1});
  });

  it('fills the nearest whole number of stars', () => {
    expect([1, 4.3, 4.5, 4.7, 5].map(filledStars)).toEqual([1, 4, 5, 5, 5]);
  });

  it('formats the average per language', () => {
    expect(formatNumber(4.3, 'en-US')).toBe('4.3');
    expect(formatNumber(4.3, 'pt-PT')).toBe('4,3');
    expect(formatNumber(4, 'fr-FR')).toBe('4,0');
  });
});

type Admin = ReturnType<typeof fakeAdminApi>;

async function seed(
  admin: Admin,
  entries: Array<{customer: string; order: string; product?: string; rating: number; comment?: string; publish?: boolean; orderId?: string; submittedAt?: string}>,
) {
  const fetchImpl = workersStrictFetch(admin.fetch);
  const ratings = createRatingStore(ADMIN_ENV, fetchImpl);
  const comments = createCommentStore(ADMIN_ENV, fetchImpl);
  for (const entry of entries) {
    const key = {
      customerId: entry.customer,
      orderId: entry.orderId ?? `gid://shopify/Order/${entry.order}`,
      productId: entry.product ?? PRODUCT_A,
    };
    await ratings?.createRating(key, entry.rating);
    if (entry.comment) {
      await comments?.saveComment(key, entry.rating, entry.comment);
      const handle = await commentHandle(key);
      if (entry.publish) admin.publish(handle);
      if (entry.submittedAt) {
        admin.records.get(handle)?.fields.push({key: 'submitted_at', value: entry.submittedAt});
      }
    }
  }
  admin.requests.length = 0;
}

/** Published comments "Comment 1"… in order of writing, all from one customer. */
function manyComments(count: number) {
  return Array.from({length: count}, (_, index) => ({
    customer: CUSTOMER_A,
    order: String(index + 1),
    rating: (index % 5) + 1,
    comment: `Comment ${index + 1}`,
    publish: true,
  }));
}

function clientFor(admin: Admin) {
  const client = createAdminClient(ADMIN_ENV, workersStrictFetch(admin.fetch));
  if (!client) throw new Error('client should be configured');
  return client;
}

describe('listProductRatingValues', () => {
  it('reads every rating of the product, filtered by product and paginated', async () => {
    const admin = fakeAdminApi({listPageSize: 2});
    await seed(admin, [
      {customer: CUSTOMER_A, order: '1', rating: 5},
      {customer: CUSTOMER_A, order: '2', rating: 4},
      {customer: CUSTOMER_B, order: '3', rating: 2},
      {customer: CUSTOMER_B, order: '4', product: PRODUCT_B, rating: 1},
    ]);

    const values = await listProductRatingValues(clientFor(admin), PRODUCT_A);

    expect(values.sort()).toEqual([2, 4, 5]);
    expect(admin.requests).toHaveLength(2);
    expect(admin.requests[0].variables).toMatchObject({
      type: 'product_rating',
      query: `fields.product_id:"${PRODUCT_A}"`,
    });
  });

  it('never selects customer or order IDs', async () => {
    const admin = fakeAdminApi();
    await listProductRatingValues(clientFor(admin), PRODUCT_A);
    expect(admin.requests[0].query).not.toMatch(/customer_id|order_id|fields\s*\{/);
  });

  it('fails closed when there are more pages than the limit', async () => {
    const admin = fakeAdminApi({listPageSize: 1});
    await seed(
      admin,
      Array.from({length: MAX_RATING_PAGES + 1}, (_, index) => ({
        customer: CUSTOMER_A,
        order: String(index + 1),
        rating: 5,
      })),
    );
    await expect(listProductRatingValues(clientFor(admin), PRODUCT_A)).rejects.toThrow(
      'too_many_ratings',
    );
  });

  it('accepts exactly the page limit', async () => {
    const admin = fakeAdminApi({listPageSize: 1});
    await seed(
      admin,
      Array.from({length: MAX_RATING_PAGES}, (_, index) => ({
        customer: CUSTOMER_A,
        order: String(index + 1),
        rating: 4,
      })),
    );
    expect(await listProductRatingValues(clientFor(admin), PRODUCT_A)).toHaveLength(
      MAX_RATING_PAGES,
    );
  });

  it('rejects a product ID that is not a product GID before querying', () => {
    expect(() => productFieldQuery('gid://shopify/Product/1" OR type:x')).toThrow('invalid_product');
  });
});

describe('published comments', () => {
  it('lists only published comments of the product, newest first, without IDs', async () => {
    const admin = fakeAdminApi({listPageSize: 2});
    await seed(admin, [
      {customer: CUSTOMER_A, order: '1', rating: 5, comment: 'Oldest published', publish: true},
      {customer: CUSTOMER_A, order: '2', rating: 4, comment: 'Still in review'},
      {customer: CUSTOMER_B, order: '3', rating: 3, comment: 'Newest published', publish: true},
      {customer: CUSTOMER_B, order: '4', product: PRODUCT_B, rating: 1, comment: 'Other piece', publish: true},
    ]);
    const store = createCommentStore(ADMIN_ENV, workersStrictFetch(admin.fetch));

    const comments = await store?.listPublished(PRODUCT_A);

    expect(comments).toEqual([
      {rating: 3, text: 'Newest published', date: expect.any(String), source: 'buyer'},
      {rating: 5, text: 'Oldest published', date: expect.any(String), source: 'buyer'},
    ]);
    expect(JSON.stringify(comments)).not.toMatch(/Customer|Order/);
  });

  it('reads every page, so older comments can be sorted and filtered', async () => {
    const admin = fakeAdminApi({listPageSize: 2});
    await seed(admin, manyComments(5));
    const store = createCommentStore(ADMIN_ENV, workersStrictFetch(admin.fetch));

    expect(await store?.listPublished(PRODUCT_A)).toHaveLength(5);
    expect(admin.requests).toHaveLength(3);
  });

  it('stops at the page limit and keeps what it read', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const admin = fakeAdminApi({listPageSize: 1});
    await seed(admin, manyComments(MAX_COMMENT_PAGES + 1));
    const store = createCommentStore(ADMIN_ENV, workersStrictFetch(admin.fetch));

    expect(await store?.listPublished(PRODUCT_A)).toHaveLength(MAX_COMMENT_PAGES);
    expect(warn).toHaveBeenCalledOnce();
  });

  it('dates and orders comments by submitted_at, else by the last edit', async () => {
    const admin = fakeAdminApi();
    // The fake clock edits these on 1 November 2026, in this order.
    await seed(admin, [
      {customer: CUSTOMER_A, order: '1', rating: 5, comment: 'No field', publish: true},
      {customer: CUSTOMER_A, order: '2', rating: 4, comment: 'With offset', publish: true, submittedAt: '2026-11-20T10:00:00+01:00'},
      {customer: CUSTOMER_A, order: '3', rating: 3, comment: 'Without offset', publish: true, submittedAt: '2026-09-01T08:30:00'},
      {customer: CUSTOMER_A, order: '4', rating: 2, comment: 'Invalid field', publish: true, submittedAt: 'last week'},
    ]);
    const store = createCommentStore(ADMIN_ENV, workersStrictFetch(admin.fetch));

    const comments = (await store?.listPublished(PRODUCT_A)) ?? [];

    expect(comments.map((comment) => comment.text)).toEqual([
      'With offset',
      'Invalid field',
      'No field',
      'Without offset',
    ]);
    expect(comments[0].date).toBe('2026-11-20T09:00:00.000Z');
    expect(comments[3].date).toBe('2026-09-01T08:30:00.000Z');
    expect(comments[1].date).toMatch(/^2026-11-01T/);
  });

  it('orders equal dates by record ID, whatever order Shopify returns', async () => {
    const admin = fakeAdminApi();
    const submittedAt = '2026-10-05T12:00:00Z';
    await seed(admin, manyComments(4).map((entry) => ({...entry, submittedAt})));
    const store = createCommentStore(ADMIN_ENV, workersStrictFetch(admin.fetch));
    const texts = async () => (await store?.listPublished(PRODUCT_A))?.map((comment) => comment.text);

    const before = await texts();
    // An unrelated change moves one record to the front of Shopify's order.
    for (const record of admin.records.values()) {
      if (record.fields.some((field) => field.value === 'Comment 1')) record.updatedAt = '2026-12-01T00:00:00Z';
    }

    expect(before).toEqual(['Comment 1', 'Comment 2', 'Comment 3', 'Comment 4']);
    expect(await texts()).toEqual(before);
  });

  it('marks demo reviews as examples from their synthetic IDs, without sending the IDs', async () => {
    const admin = fakeAdminApi();
    await seed(admin, [
      {customer: CUSTOMER_A, order: '1', rating: 5, comment: 'Real', publish: true},
      {customer: 'demo-customer-0001', orderId: 'demo-order-0001', order: '', rating: 4, comment: 'Demo', publish: true},
    ]);
    const store = createCommentStore(ADMIN_ENV, workersStrictFetch(admin.fetch));

    const comments = (await store?.listPublished(PRODUCT_A)) ?? [];

    expect(Object.fromEntries(comments.map(({text, source}) => [text, source]))).toEqual({
      Real: 'buyer',
      Demo: 'example',
    });
    expect(JSON.stringify(comments)).not.toMatch(/demo-|gid:/);
  });

  it('skips incomplete published records and still lists the others', async () => {
    const admin = fakeAdminApi();
    await seed(admin, [
      {customer: CUSTOMER_A, order: '1', rating: 5, comment: 'Complete', publish: true},
      {customer: CUSTOMER_A, order: '2', rating: 4, comment: 'Bad rating', publish: true},
      {customer: CUSTOMER_A, order: '3', rating: 3, comment: 'No text', publish: true},
      {customer: CUSTOMER_A, order: '4', rating: 2, comment: 'No date', publish: true},
    ]);
    const field = (text: string) => {
      const record = [...admin.records.values()].find((stored) =>
        stored.fields.some((entry) => entry.key === 'comment' && entry.value === text),
      );
      if (!record) throw new Error(`no record for ${text}`);
      return record;
    };
    const set = (text: string, key: string, value: string) => {
      const entry = field(text).fields.find((stored) => stored.key === key);
      if (entry) entry.value = value;
    };
    set('Bad rating', 'rating', '9');
    set('No text', 'comment', '');
    field('No date').updatedAt = '';
    const store = createCommentStore(ADMIN_ENV, workersStrictFetch(admin.fetch));

    expect((await store?.listPublished(PRODUCT_A))?.map((comment) => comment.text)).toEqual([
      'Complete',
    ]);
  });

  it('hides a published comment again once its author edits it', async () => {
    const admin = fakeAdminApi();
    await seed(admin, [{customer: CUSTOMER_A, order: '1', rating: 5, comment: 'First', publish: true}]);
    const store = createCommentStore(ADMIN_ENV, workersStrictFetch(admin.fetch));
    await store?.saveComment(
      {customerId: CUSTOMER_A, orderId: 'gid://shopify/Order/1', productId: PRODUCT_A},
      5,
      'Edited',
    );

    expect(await store?.listPublished(PRODUCT_A)).toEqual([]);
  });
});

describe('loadProductReviews', () => {
  const load = (admin: Admin, options: Partial<Parameters<typeof loadProductReviews>[0]> = {}) =>
    loadProductReviews({
      env: ADMIN_ENV,
      productId: PRODUCT_A,
      query: parseReviewQuery(new URLSearchParams()),
      fetchImpl: workersStrictFetch(admin.fetch),
      ...options,
    });

  it('gives the average and count of all ratings and the published comments', async () => {
    const admin = fakeAdminApi();
    await seed(admin, [
      {customer: CUSTOMER_A, order: '1', rating: 5, comment: 'Gorgeous', publish: true},
      {customer: CUSTOMER_A, order: '2', rating: 4, comment: 'Waiting for review'},
      {customer: CUSTOMER_B, order: '3', rating: 4},
    ]);

    expect(await load(admin)).toEqual({
      status: 'ready',
      summary: {average: 4.3, count: 3},
      reviews: {
        items: [{rating: 5, text: 'Gorgeous', date: expect.any(String), source: 'buyer'}],
        matching: 1,
        total: 1,
        counts: {1: 0, 2: 0, 3: 0, 4: 0, 5: 1},
        query: {sort: 'newest', rating: null, page: 1},
      },
    });
  });

  it('is ready with no ratings for a product nobody has rated', async () => {
    expect(await load(fakeAdminApi())).toEqual({
      status: 'ready',
      summary: {average: null, count: 0},
      reviews: expect.objectContaining({items: [], matching: 0, total: 0}),
    });
  });

  it('is unavailable without Admin configuration', async () => {
    const admin = fakeAdminApi();
    expect(await load(admin, {env: {PUBLIC_STORE_DOMAIN: 'mock.shop'}})).toEqual({
      status: 'unavailable',
    });
    expect(admin.requests).toHaveLength(0);
  });

  it.each(['http', 'graphql', 'network'] as const)(
    'reports a %s failure as an error instead of throwing',
    async (kind) => {
      const admin = fakeAdminApi();
      admin.fail(kind);
      expect(await load(admin)).toEqual({status: 'error'});
    },
  );

  it('reports an unexpected error as an error instead of throwing', async () => {
    const admin = fakeAdminApi();
    // A response of the wrong shape makes the store throw a TypeError, not a RatingStoreError.
    const fetchImpl: typeof fetch = async (input, init) =>
      String(init?.body).includes('metaobjects(')
        ? new Response(JSON.stringify({data: {metaobjects: null}}))
        : admin.fetch(input, init);

    expect(await load(admin, {fetchImpl: workersStrictFetch(fetchImpl)})).toEqual({
      status: 'error',
    });
    expect(console.error).toHaveBeenCalledWith(
      '[ratings] unexpected error loading product reviews:',
      'TypeError',
    );
  });

  it('sorts and filters all the comments, not just the newest ones', async () => {
    const admin = fakeAdminApi({listPageSize: 10});
    // 25 comments; the only 5-star one is the oldest.
    await seed(
      admin,
      manyComments(25).map((entry, index) => ({...entry, rating: index === 0 ? 5 : 2})),
    );
    const view = await load(admin, {
      query: parseReviewQuery(new URLSearchParams('review_rating=5')),
    });

    if (view.status !== 'ready') throw new Error('reviews should be ready');
    expect(view.reviews.items.map((comment) => comment.text)).toEqual(['Comment 1']);
    expect(view.reviews.total).toBe(25);
    // The average and count still cover every rating.
    expect(view.summary).toEqual({average: 2.1, count: 25});

    const highest = await load(admin, {
      query: parseReviewQuery(new URLSearchParams('review_sort=highest')),
    });
    if (highest.status !== 'ready') throw new Error('reviews should be ready');
    expect(highest.reviews.items).toHaveLength(REVIEWS_PER_PAGE);
    expect(highest.reviews.items[0].text).toBe('Comment 1');
  });

  describe('with the worker cache', () => {
    function cacheFor() {
      const pending: Array<Promise<unknown>> = [];
      const withCache = createWithCache({
        cache: new InMemoryCache(),
        waitUntil: (promise) => {
          pending.push(promise);
        },
        request: new Request('https://shop.example/products/x'),
      });
      return {withCache, settle: () => Promise.all(pending)};
    }

    it('serves repeated views from the cache', async () => {
      const admin = fakeAdminApi();
      await seed(admin, [{customer: CUSTOMER_A, order: '1', rating: 5}]);
      const {withCache, settle} = cacheFor();

      const first = await load(admin, {withCache});
      await settle();
      const calls = admin.requests.length;
      const second = await load(admin, {withCache});

      expect(second).toEqual(first);
      expect(admin.requests.length).toBe(calls);
    });

    it('shares one cache entry between sorts, filters and pages', async () => {
      const admin = fakeAdminApi();
      await seed(admin, manyComments(12));
      const {withCache, settle} = cacheFor();
      await load(admin, {withCache});
      await settle();
      const calls = admin.requests.length;

      const filtered = await load(admin, {
        withCache,
        query: parseReviewQuery(new URLSearchParams('review_rating=2&review_sort=lowest')),
      });

      expect(admin.requests.length).toBe(calls);
      expect(filtered.status === 'ready' && filtered.reviews.matching).toBe(3);
    });

    it('keeps products apart in the cache', async () => {
      const admin = fakeAdminApi();
      await seed(admin, [{customer: CUSTOMER_A, order: '1', rating: 5}]);
      const {withCache, settle} = cacheFor();
      await load(admin, {withCache});
      await settle();

      expect(await load(admin, {withCache, productId: PRODUCT_B})).toMatchObject({
        summary: {count: 0},
      });
    });

    it('does not cache an error', async () => {
      const admin = fakeAdminApi();
      const {withCache, settle} = cacheFor();
      admin.fail('http');
      expect(await load(admin, {withCache})).toEqual({status: 'error'});
      await settle();

      admin.fail(null);
      expect(await load(admin, {withCache})).toMatchObject({status: 'ready'});
    });

    it('reports a failing cache as an error instead of throwing', async () => {
      const admin = fakeAdminApi();
      const withCache = {
        run: () => Promise.reject(new Error('cache down')),
      } as unknown as Parameters<typeof loadProductReviews>[0]['withCache'];

      expect(await load(admin, {withCache})).toEqual({status: 'error'});
    });
  });
});
