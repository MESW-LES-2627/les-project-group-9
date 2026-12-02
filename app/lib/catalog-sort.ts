import type {ProductCollectionSortKeys} from '@shopify/hydrogen/storefront-api-types';
import type {MessageKey} from '~/lib/i18n';

/** A sort option of a collection listing: its label and the Storefront API sort. */
export type CatalogSortOption = {
  labelKey: MessageKey;
  sortKey: ProductCollectionSortKeys;
  reverse: boolean;
};

/**
 * Sort options of collection listings, in toolbar order. `featured` is the
 * collection's default order as set in the Shopify admin.
 */
export const CATALOG_SORT_OPTIONS = {
  featured: {
    labelKey: 'catalog.sort.featured',
    sortKey: 'COLLECTION_DEFAULT',
    reverse: false,
  },
  bestselling: {
    labelKey: 'catalog.sort.bestselling',
    sortKey: 'BEST_SELLING',
    reverse: false,
  },
  newest: {
    labelKey: 'catalog.sort.newest',
    sortKey: 'CREATED',
    reverse: true,
  },
  'price-asc': {
    labelKey: 'catalog.sort.priceAsc',
    sortKey: 'PRICE',
    reverse: false,
  },
  'price-desc': {
    labelKey: 'catalog.sort.priceDesc',
    sortKey: 'PRICE',
    reverse: true,
  },
  'for-you': {
    labelKey: 'catalog.sort.forYou',
    sortKey: 'COLLECTION_DEFAULT',
    reverse: false,
  },
} as const satisfies Record<string, CatalogSortOption>;

export type CatalogSort = keyof typeof CATALOG_SORT_OPTIONS;

export const DEFAULT_CATALOG_SORT: CatalogSort = 'featured';

/**
 * Returns the requested sort when it is one of `allowed`, otherwise the
 * default (`featured`).
 */
export function resolveCatalogSort(
  requested: string | null,
  allowed: readonly CatalogSort[],
): CatalogSort {
  return allowed.find((sort) => sort === requested) ?? DEFAULT_CATALOG_SORT;
}

/** Every sort option key, in toolbar order. */
export const ALL_CATALOG_SORTS = Object.keys(
  CATALOG_SORT_OPTIONS,
) as CatalogSort[];
