import {describe, expect, it} from 'vitest';
import {
  ALL_CATALOG_SORTS,
  CATALOG_SORT_OPTIONS,
  resolveCatalogSort,
} from '~/lib/catalog-sort';
import {
  isTrendingHandle,
  TRENDING_COLLECTION_HANDLE,
  TRENDING_SORTS,
  trendingRedirectPath,
  trendingStatus,
} from '~/lib/trending';

describe('resolveCatalogSort', () => {
  it('keeps an allowed sort', () => {
    expect(resolveCatalogSort('price-asc', ALL_CATALOG_SORTS)).toBe('price-asc');
  });

  it('falls back to the collection default order', () => {
    expect(resolveCatalogSort(null, ALL_CATALOG_SORTS)).toBe('featured');
    expect(resolveCatalogSort('toString', ALL_CATALOG_SORTS)).toBe('featured');
    expect(resolveCatalogSort('for-you', ['featured', 'newest'])).toBe(
      'featured',
    );
  });

  it('maps "featured" to the order set in the Shopify admin', () => {
    expect(CATALOG_SORT_OPTIONS.featured).toMatchObject({
      sortKey: 'COLLECTION_DEFAULT',
      reverse: false,
    });
  });
});

describe('Trending configuration', () => {
  it('reads the editorial selection from the "trending" collection', () => {
    expect(TRENDING_COLLECTION_HANDLE).toBe('trending');
    expect(isTrendingHandle('trending')).toBe(true);
    expect(isTrendingHandle('watches')).toBe(false);
  });

  it('never offers the personalised "For you" order', () => {
    expect(TRENDING_SORTS).not.toContain('for-you');
    expect(TRENDING_SORTS[0]).toBe('featured');
  });

  it('keeps the query string when redirecting to the Trending page', () => {
    expect(trendingRedirectPath('')).toBe('/trending');
    expect(trendingRedirectPath('?sort=newest&cursor=abc')).toBe(
      '/trending?sort=newest&cursor=abc',
    );
  });
});

describe('trendingStatus', () => {
  const base = {found: true, productCount: 3, filtered: false, paginated: false};

  it('lists a selection with products', () => {
    expect(trendingStatus(base)).toBe('ready');
  });

  it('reports a missing collection', () => {
    expect(trendingStatus({...base, found: false, productCount: 0})).toBe(
      'missing',
    );
  });

  it('reports an empty selection', () => {
    expect(trendingStatus({...base, productCount: 0})).toBe('empty');
  });

  it('keeps the listing when filters or a cursor give no products', () => {
    expect(trendingStatus({...base, productCount: 0, filtered: true})).toBe(
      'ready',
    );
    expect(trendingStatus({...base, productCount: 0, paginated: true})).toBe(
      'ready',
    );
  });
});
