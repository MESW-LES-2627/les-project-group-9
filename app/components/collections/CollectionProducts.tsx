import type {ComponentProps} from 'react';
import {Pagination} from '@shopify/hydrogen';
import {ProductItem} from '~/components/product/ProductItem';
import {CatalogFilters} from '~/components/collections/CatalogFilters';
import {useTranslation} from '~/lib/i18n';
import type {CatalogProduct} from '~/lib/jeweliette-catalog';

type Connection<Product> = ComponentProps<
  typeof Pagination<Product>
>['connection'] & {
  filters: ComponentProps<typeof CatalogFilters>['filters'];
};

type Props<Product extends CatalogProduct> = {
  products: Connection<Product>;
  /** Changes whenever the listing changes (sort, filters), to reset pagination. */
  paginationKey: string;
  selectedFilters: string[];
  priceMin: string;
  priceMax: string;
  /** Link that clears the filters and the sort. */
  clearHref: string;
  sort: string;
  sortOptions: Array<{value: string; label: string}>;
};

/**
 * A collection's product listing: the filter and sort toolbar, the product
 * card grid, a "no pieces" message and cursor pagination ("Load previous" /
 * "Load more"), shared by collection pages and the Trending page.
 */
export function CollectionProducts<Product extends CatalogProduct>({
  products,
  paginationKey,
  selectedFilters,
  priceMin,
  priceMax,
  clearHref,
  sort,
  sortOptions,
}: Props<Product>) {
  const t = useTranslation();

  return (
    <Pagination key={paginationKey} connection={products}>
      {({nodes, PreviousLink, NextLink, isLoading}) => (
        <>
          <CatalogFilters
            filters={products.filters}
            selectedFilters={selectedFilters}
            priceMin={priceMin}
            priceMax={priceMax}
            clearHref={clearHref}
            currencyCode={nodes[0]?.priceRange.minVariantPrice.currencyCode}
            sort={sort}
            sortOptions={sortOptions}
          />

          <p className="mt-4 text-xs uppercase tracking-widest text-primary">
            {t('catalog.piecesLoaded', {count: nodes.length})}
          </p>

          <div className="mt-6 flex justify-center">
            <PreviousLink className="inline-flex min-h-10 items-center border-b border-primary text-[11px] uppercase tracking-widest text-primary">
              {isLoading ? t('common.loading') : t('common.loadPrevious')}
            </PreviousLink>
          </div>

          {nodes.length > 0 ? (
            <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 xl:grid-cols-4">
              {nodes.map((product, index) => (
                <ProductItem
                  key={product.id}
                  product={product}
                  loading={index < 8 ? 'eager' : 'lazy'}
                />
              ))}
            </div>
          ) : (
            <div className="mt-8 border-y border-line py-16 text-center">
              <h2 className="font-display text-2xl">{t('catalog.noPieces')}</h2>

              <p className="mt-3 text-sm text-primary">
                {t('catalog.noPiecesHint')}
              </p>
            </div>
          )}

          <div className="mt-12 flex justify-center">
            <NextLink className="inline-flex min-h-11 items-center border border-primary px-6 text-[11px] uppercase tracking-widest text-primary transition-colors hover:bg-bark hover:text-white">
              {isLoading ? t('common.loading') : t('common.loadMore')}
            </NextLink>
          </div>
        </>
      )}
    </Pagination>
  );
}
