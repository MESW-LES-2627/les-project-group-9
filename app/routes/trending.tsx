import {data, Link, useLoaderData} from 'react-router';
import {Analytics, getPaginationVariables} from '@shopify/hydrogen';
import type {Route} from './+types/trending';
import {
  translatorFromMatches,
  useTranslation,
  type MessageKey,
} from '~/lib/i18n';
import {
  JEWELIETTE_CATALOG_FILTER_FRAGMENT,
  JEWELIETTE_PRODUCT_CARD_FRAGMENT,
} from '~/lib/jeweliette-catalog';
import {CATALOG_SORT_OPTIONS, resolveCatalogSort} from '~/lib/catalog-sort';
import {readCatalogFilters} from '~/lib/search';
import {
  TRENDING_COLLECTION_HANDLE,
  TRENDING_PATH,
  TRENDING_SORTS,
  trendingStatus,
  type TrendingStatus,
} from '~/lib/trending';
import {CollectionProducts} from '~/components/collections/CollectionProducts';

/** Products per page, as on collection pages. */
const PAGE_SIZE = 12;

export const meta: Route.MetaFunction = ({data, matches}) => {
  const t = translatorFromMatches(matches);
  const collection = data?.collection;
  return [
    {title: `${collection?.title || t('menu.trending')} | Jeweliette`},
    {
      name: 'description',
      content: collection?.description || t('meta.trendingDescription'),
    },
  ];
};

/**
 * Loads the Trending selection: the Shopify collection
 * `TRENDING_COLLECTION_HANDLE`, in the order the shopper chose (the admin's
 * default order unless they sorted). A missing collection answers 404 and a
 * Storefront API failure 503, each with its own message on the page; neither
 * falls back to another catalogue.
 */
export async function loader({context, request}: Route.LoaderArgs) {
  const url = new URL(request.url);
  const sort = resolveCatalogSort(url.searchParams.get('sort'), TRENDING_SORTS);
  const {selectedFilters, filters, priceMin, priceMax} = readCatalogFilters(
    url.searchParams,
  );
  const pagination = getPaginationVariables(request, {pageBy: PAGE_SIZE});
  const listing = {sort, selectedFilters, priceMin, priceMax};

  let collection;
  try {
    ({collection} = await context.storefront.query(TRENDING_QUERY, {
      variables: {
        handle: TRENDING_COLLECTION_HANDLE,
        filters,
        sortKey: CATALOG_SORT_OPTIONS[sort].sortKey,
        reverse: CATALOG_SORT_OPTIONS[sort].reverse,
        ...pagination,
      },
    }));
  } catch (error) {
    console.error('Trending collection could not be loaded', error);
    return data(
      {status: 'unavailable' as TrendingStatus, collection: null, ...listing},
      {status: 503, headers: {'Cache-Control': 'no-store'}},
    );
  }

  const status = trendingStatus({
    found: Boolean(collection),
    productCount: collection?.products.nodes.length ?? 0,
    filtered: selectedFilters.length > 0 || Boolean(priceMin || priceMax),
    paginated: url.searchParams.has('cursor'),
  });

  return data(
    {status: status as TrendingStatus, collection: collection ?? null, ...listing},
    {status: status === 'missing' ? 404 : 200},
  );
}

/** Message keys of the states that replace the listing. */
const STATE_MESSAGES: Record<
  Exclude<TrendingStatus, 'ready'>,
  {title: MessageKey; text: MessageKey}
> = {
  empty: {title: 'trending.empty.title', text: 'trending.empty.text'},
  missing: {title: 'trending.missing.title', text: 'trending.missing.text'},
  unavailable: {
    title: 'trending.unavailable.title',
    text: 'trending.unavailable.text',
  },
};

const STATE_LINK_CLASS =
  'inline-flex min-h-[44px] items-center border border-primary px-6 text-[11px] uppercase tracking-widest text-primary transition-colors hover:bg-bark hover:text-white';

export default function TrendingPage() {
  const {status, collection, sort, selectedFilters, priceMin, priceMax} =
    useLoaderData<typeof loader>();
  const t = useTranslation();

  return (
    <section className="mx-auto max-w-[1400px] px-[4vw] pb-20 pt-10 tablet:pt-14">
      <header className="mx-auto max-w-2xl text-center">
        <p className="text-[11px] uppercase tracking-[0.2em] text-primary">
          {t('trending.eyebrow')}
        </p>

        <h1 className="mt-3 font-display text-[clamp(2.25rem,4vw,3.5rem)] leading-none tracking-tight">
          {collection?.title || t('menu.trending')}
        </h1>

        {collection?.description ? (
          <p className="mx-auto mt-4 max-w-md text-sm leading-6 text-primary">
            {collection.description}
          </p>
        ) : null}
      </header>

      {status !== 'ready' ? (
        <TrendingState status={status} />
      ) : collection ? (
        <CollectionProducts
          products={collection.products}
          paginationKey={JSON.stringify([
            collection.id,
            sort,
            selectedFilters,
            priceMin,
            priceMax,
          ])}
          selectedFilters={selectedFilters}
          priceMin={priceMin}
          priceMax={priceMax}
          clearHref={TRENDING_PATH}
          sort={sort}
          sortOptions={TRENDING_SORTS.map((value) => ({
            value,
            label: t(CATALOG_SORT_OPTIONS[value].labelKey),
          }))}
        />
      ) : null}

      {collection ? (
        <Analytics.CollectionView
          data={{collection: {id: collection.id, handle: collection.handle}}}
        />
      ) : null}
    </section>
  );
}

/** The empty, missing or unavailable message that replaces the listing. */
function TrendingState({status}: {status: Exclude<TrendingStatus, 'ready'>}) {
  const t = useTranslation();
  const messages = STATE_MESSAGES[status];

  return (
    <div
      className="mt-10 border-y border-line py-16 text-center"
      role={status === 'unavailable' ? 'alert' : 'status'}
    >
      <h2 className="font-display text-2xl">{t(messages.title)}</h2>

      <p className="mt-3 text-sm text-primary">{t(messages.text)}</p>

      <div className="mt-8 flex flex-wrap justify-center gap-4">
        {status === 'unavailable' ? (
          <Link to={TRENDING_PATH} className={STATE_LINK_CLASS}>
            {t('trending.retry')}
          </Link>
        ) : null}
        <Link to="/collections" className={STATE_LINK_CLASS}>
          {t('trending.browseCollections')}
        </Link>
      </div>
    </div>
  );
}

const TRENDING_QUERY = `#graphql
  ${JEWELIETTE_PRODUCT_CARD_FRAGMENT}
  ${JEWELIETTE_CATALOG_FILTER_FRAGMENT}

  query TrendingCollection(
    $handle: String!
    $country: CountryCode
    $language: LanguageCode
    $first: Int
    $last: Int
    $startCursor: String
    $endCursor: String
    $filters: [ProductFilter!]
    $sortKey: ProductCollectionSortKeys
    $reverse: Boolean
  ) @inContext(country: $country, language: $language) {
    collection(handle: $handle) {
      id
      handle
      title
      description

      products(
        first: $first
        last: $last
        before: $startCursor
        after: $endCursor
        filters: $filters
        sortKey: $sortKey
        reverse: $reverse
      ) {
        nodes {
          ...JewelietteProductCard
        }

        filters {
          ...JewelietteCatalogFilter
        }

        pageInfo {
          hasPreviousPage
          hasNextPage
          endCursor
          startCursor
        }
      }
    }
  }
` as const;
