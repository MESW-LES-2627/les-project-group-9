import type {PublicComment} from './comment-store.server';
import {isRatingValue, RATING_VALUES} from './rating';

/** Sort orders of a product's written reviews, in menu order (US-061). */
export const REVIEW_SORTS = ['newest', 'highest', 'lowest'] as const;
export type ReviewSort = (typeof REVIEW_SORTS)[number];
export const DEFAULT_REVIEW_SORT: ReviewSort = 'newest';

/** Written reviews added by each "Show more". */
export const REVIEWS_PER_PAGE = 10;

/** URL parameters that hold the review list state. */
export const REVIEW_PARAMS = {
  sort: 'review_sort',
  rating: 'review_rating',
  page: 'review_page',
} as const;

const REVIEW_PARAM_NAMES: readonly string[] = Object.values(REVIEW_PARAMS);

/** What the shopper asked to see. Page N shows the first N pages of reviews. */
export type ReviewQuery = {
  sort: ReviewSort;
  rating: number | null;
  page: number;
};

/** The part of a product's written reviews that the page shows. */
export type ReviewList = {
  items: PublicComment[];
  /** Reviews that match the star filter; `items` may be fewer. */
  matching: number;
  /** All written reviews, whatever the filter. */
  total: number;
  /** Written reviews per star value, whatever the filter. */
  counts: Record<number, number>;
  /** The state shown: `page` never exceeds the last one that adds reviews. */
  query: ReviewQuery;
};

/** Whether a URL parameter belongs to the review list, not to a product option. */
export function isReviewParam(name: string): boolean {
  return REVIEW_PARAM_NAMES.includes(name);
}

/** Reads the review list state from the URL; unknown values give the default. */
export function parseReviewQuery(params: URLSearchParams): ReviewQuery {
  const sort = params.get(REVIEW_PARAMS.sort);
  const rating = params.get(REVIEW_PARAMS.rating) ?? '';
  const page = params.get(REVIEW_PARAMS.page) ?? '';
  return {
    sort: REVIEW_SORTS.find((value) => value === sort) ?? DEFAULT_REVIEW_SORT,
    // Exact digits only: "05", "5.0" or "1e0" are not values the page writes.
    rating: /^[1-5]$/.test(rating) ? Number(rating) : null,
    page: /^[1-9]\d{0,3}$/.test(page) ? Number(page) : 1,
  };
}

/**
 * The query string for another review list state, keeping every other
 * parameter (product options). Defaults are left out. Changing the sort or the
 * filter starts again at the first page.
 */
export function reviewSearch(
  params: URLSearchParams,
  change: Partial<ReviewQuery>,
): string {
  const next = new URLSearchParams(params);
  const query = {...parseReviewQuery(params), page: 1, ...change};
  for (const name of REVIEW_PARAM_NAMES) next.delete(name);
  if (query.sort !== DEFAULT_REVIEW_SORT)
    next.set(REVIEW_PARAMS.sort, query.sort);
  if (query.rating !== null)
    next.set(REVIEW_PARAMS.rating, String(query.rating));
  if (query.page > 1) next.set(REVIEW_PARAMS.page, String(query.page));
  return `?${next.toString()}`;
}

/**
 * Adds the current review list state to a variant's query string. Reviews
 * belong to the product, so choosing a variant does not change the list.
 */
export function withReviewParams(
  variantQuery: string,
  params: URLSearchParams,
): string {
  const kept = new URLSearchParams(
    [...params].filter(([name]) => isReviewParam(name)),
  ).toString();
  return [variantQuery, kept].filter(Boolean).join('&');
}

/**
 * Sorts, filters and cuts a product's written reviews. `comments` must be
 * newest first with ties already resolved (`CommentStore.listPublished`); the
 * sort is stable, so equal ratings keep that order.
 */
export function listReviews(
  comments: readonly PublicComment[],
  query: ReviewQuery,
): ReviewList {
  const counts: Record<number, number> = Object.fromEntries(
    RATING_VALUES.map((value) => [value, 0]),
  );
  for (const {rating} of comments) if (isRatingValue(rating)) counts[rating]++;

  const matching =
    query.rating === null
      ? [...comments]
      : comments.filter((comment) => comment.rating === query.rating);
  if (query.sort === 'highest') matching.sort((a, b) => b.rating - a.rating);
  if (query.sort === 'lowest') matching.sort((a, b) => a.rating - b.rating);

  const lastPage = Math.max(1, Math.ceil(matching.length / REVIEWS_PER_PAGE));
  const page = Math.min(query.page, lastPage);
  return {
    items: matching.slice(0, page * REVIEWS_PER_PAGE),
    matching: matching.length,
    total: comments.length,
    counts,
    query: {...query, page},
  };
}
