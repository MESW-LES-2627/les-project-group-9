import {ALL_CATALOG_SORTS, type CatalogSort} from '~/lib/catalog-sort';

/**
 * Handle of the Shopify collection that holds the Trending selection (US-076).
 * The store admin picks its products and their default order in the Shopify
 * admin; the storefront never chooses or ranks them.
 */
export const TRENDING_COLLECTION_HANDLE = 'trending';

/** Path of the dedicated Trending page. */
export const TRENDING_PATH = '/trending';

/**
 * Sorts offered on the Trending page: the collection sorts without the
 * personalised "For you" order (personalised Trending is out of scope).
 */
export const TRENDING_SORTS: readonly CatalogSort[] = ALL_CATALOG_SORTS.filter(
  (sort) => sort !== 'for-you',
);

/**
 * What the Trending page shows:
 * - `ready`: the listing (which may say "no pieces" when filters match nothing);
 * - `empty`: the selection has no products;
 * - `missing`: the store has no published Trending collection;
 * - `unavailable`: Shopify could not be reached.
 */
export type TrendingStatus = 'ready' | 'empty' | 'missing' | 'unavailable';

/** True for the Trending collection's handle, which has its own page. */
export function isTrendingHandle(handle: string): boolean {
  return handle === TRENDING_COLLECTION_HANDLE;
}

/** The Trending page path, keeping the query string (sort, filters, cursor). */
export function trendingRedirectPath(search: string): string {
  return `${TRENDING_PATH}${search}`;
}

/**
 * Decides the Trending page state from a loaded collection. A page with no
 * products is "empty" only when it is the first page of the unfiltered
 * selection; otherwise the listing explains that the filters match nothing.
 */
export function trendingStatus({
  found,
  productCount,
  filtered,
  paginated,
}: {
  found: boolean;
  productCount: number;
  /** Filters or a price range are applied. */
  filtered: boolean;
  /** A pagination cursor is in the request. */
  paginated: boolean;
}): Exclude<TrendingStatus, 'unavailable'> {
  if (!found) return 'missing';
  if (productCount === 0 && !filtered && !paginated) return 'empty';
  return 'ready';
}
