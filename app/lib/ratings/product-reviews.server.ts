import {CacheCustom, type WithCache} from '@shopify/hydrogen';
import type {AccessTokenCache} from './admin-token.server';
import {
  createAdminClient,
  RatingStoreError,
  readAdminConfig,
  type RatingStoreEnv,
} from './admin-client.server';
import {ShopifyCommentStore, type PublicComment} from './comment-store.server';
import {listProductRatingValues} from './rating-store.server';
import {listReviews, type ReviewList, type ReviewQuery} from './review-listing';
import {summarizeRatings, type RatingSummary} from './reviews';

/** What the product page shows in its reviews section. Codes, not text. */
export type ProductReviewsView =
  | {status: 'unavailable'}
  | {status: 'error'}
  | {status: 'ready'; summary: RatingSummary; reviews: ReviewList};

/** What is read from Shopify and cached: every published comment, unfiltered. */
type ProductReviewsData =
  | {status: 'error'}
  | {status: 'ready'; summary: RatingSummary; comments: PublicComment[]};

/**
 * Public reviews must appear without hammering the Admin API on every page
 * view: a published comment shows up within about a minute (five while stale).
 */
const REVIEWS_CACHE = CacheCustom({
  mode: 'public',
  maxAge: 60,
  staleWhileRevalidate: 240,
});

/**
 * Loads a product's public reviews (US-060): the average and number of all
 * ratings, and the published comments that `query` asks for (US-061). Customer
 * and order IDs never leave this function. It never throws, so the product
 * page always renders.
 *
 * With `withCache` (the worker cache), only complete results are cached. One
 * entry per product holds every comment, so sorting, filtering and paging do
 * not read Shopify again.
 */
export async function loadProductReviews({
  env,
  productId,
  query,
  withCache,
  fetchImpl = fetch,
  tokenCache,
}: {
  env: RatingStoreEnv;
  productId: string;
  query: ReviewQuery;
  withCache?: WithCache;
  fetchImpl?: typeof fetch;
  tokenCache?: AccessTokenCache;
}): Promise<ProductReviewsView> {
  const client = createAdminClient(env, fetchImpl, tokenCache);
  if (!client) return {status: 'unavailable'};

  const load = async (): Promise<ProductReviewsData> => {
    try {
      const [values, comments] = await Promise.all([
        listProductRatingValues(client, productId),
        new ShopifyCommentStore(client).listPublished(productId),
      ]);
      return {status: 'ready', summary: summarizeRatings(values), comments};
    } catch (error) {
      if (error instanceof RatingStoreError) {
        console.error('[ratings] loading product reviews failed:', error.code);
        return {status: 'error'};
      }
      throw error;
    }
  };

  try {
    const data = withCache
      ? await withCache.run(
          {
            // v2: the cached value changed in US-061 (every comment, with its source).
            cacheKey: [
              'product-reviews-v2',
              readAdminConfig(env)?.domain ?? '',
              productId,
            ],
            cacheStrategy: REVIEWS_CACHE,
            shouldCacheResult: (result) => result.status === 'ready',
          },
          load,
        )
      : await load();
    if (data.status !== 'ready') return data;
    return {
      status: 'ready',
      summary: data.summary,
      reviews: listReviews(data.comments, query),
    };
  } catch (error) {
    console.error(
      '[ratings] unexpected error loading product reviews:',
      error instanceof Error ? error.name : 'unknown',
    );
    return {status: 'error'};
  }
}
