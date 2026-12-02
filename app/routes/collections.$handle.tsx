import {data, redirect, useLoaderData} from 'react-router';
import {Analytics, getPaginationVariables} from '@shopify/hydrogen';
import type {Route} from './+types/collections.$handle';
import {translatorFromMatches, useTranslation} from '~/lib/i18n';
import {redirectIfHandleIsLocalized} from '~/lib/redirect';
import {
  JEWELIETTE_CATALOG_FILTER_FRAGMENT,
  JEWELIETTE_RECOMMENDATION_PRODUCT_FRAGMENT,
} from '~/lib/jeweliette-catalog';
import {readCustomerProfile} from '~/lib/profile/customer.server';
import {rankProductIds} from '~/lib/recommendation/rank';
import {toProductTraits} from '~/lib/recommendation/traits';
import {CollectionProducts} from '~/components/collections/CollectionProducts';
import {readCatalogFilters} from '~/lib/search';
import {
  ALL_CATALOG_SORTS,
  CATALOG_SORT_OPTIONS,
  resolveCatalogSort,
} from '~/lib/catalog-sort';
import {isTrendingHandle, trendingRedirectPath} from '~/lib/trending';

export const meta: Route.MetaFunction = ({data, matches}) => {
  const t = translatorFromMatches(matches);
  return [
    {
      title: `${data?.collection.title || t('meta.collectionFallback')} | Jeweliette`,
    },
    {
      name: 'description',
      content: data?.collection.description || t('meta.collectionDescription'),
    },
  ];
};

export async function loader({context, params, request}: Route.LoaderArgs) {
  if (!params.handle) {throw redirect('/collections');}
  const url = new URL(request.url);
  // The Trending collection has its own page (US-076).
  if (isTrendingHandle(params.handle)) {
    throw redirect(trendingRedirectPath(url.search));
  }
  const validSort = resolveCatalogSort(
    url.searchParams.get('sort'),
    ALL_CATALOG_SORTS,
  );
  const {selectedFilters, filters, priceMin, priceMax} = readCatalogFilters(url.searchParams);
  const loggedIn = await context.customerAccount.isLoggedIn().catch(() => false);
  const sort = validSort === 'for-you' && !loggedIn ? 'featured' : validSort;

  const paginationVariables = getPaginationVariables(
    request,
    {
      pageBy: 12,
    },
  );

  const {collection} = await context.storefront.query(
    COLLECTION_QUERY,
    {
      variables: {
        handle: params.handle,
        filters,
        sortKey: CATALOG_SORT_OPTIONS[sort].sortKey,
        reverse: CATALOG_SORT_OPTIONS[sort].reverse,
        ...paginationVariables,
      },
    },
  );

  if (!collection) {
    throw new Response('Collection not found.', {
      status: 404,
    });
  }

  redirectIfHandleIsLocalized(request, {
    handle: params.handle,
    data: collection,
  });

  let products = collection.products;

  if (sort === 'for-you' && loggedIn) {
    try {
      const profile = await readCustomerProfile(context);
      const nodes = collection.products.nodes;
      const traits = nodes.map(toProductTraits);
      const favoriteIds = new Set(profile.favorites);
      const favorites = traits.filter((product) =>
        favoriteIds.has(product.id),
      );
      const byId = new Map(nodes.map((product) => [product.id, product]));

      products = {
        ...collection.products,
        nodes: rankProductIds(traits, {
          favorites,
          preferences: profile.preferences,
        })
          .map((id) => byId.get(id))
          .filter(
            (product): product is (typeof nodes)[number] => Boolean(product),
          ),
      };
    } catch (error) {
      console.error('Collection personalization failed', error);
    }
  }

  return data(
    {
      collection,
      products,
      sort,
      selectedFilters,
      priceMin,
      priceMax,
      canPersonalize: loggedIn,
      paginationKey: JSON.stringify([
        collection.id,
        sort,
        selectedFilters,
        priceMin,
        priceMax,
      ]),
    },
    {
      headers:
        sort === 'for-you'
          ? {'Cache-Control': 'private, no-store', Vary: 'Cookie'}
          : undefined,
    },
  );
}

export default function CollectionPage() {
  const {
    collection,
    products,
    sort,
    selectedFilters,
    priceMin,
    priceMax,
    canPersonalize,
    paginationKey,
  } = useLoaderData<typeof loader>();
  const t = useTranslation();

  return (
    <section className="mx-auto max-w-[1400px] px-[4vw] pb-20 pt-10 tablet:pt-14">
      <header className="mx-auto max-w-2xl text-center">
        <p className="text-[11px] uppercase tracking-[0.2em] text-primary">
          {t('catalog.collectionsEyebrow')}
        </p>

        <h1 className="mt-3 font-display text-[clamp(2.25rem,4vw,3.5rem)] leading-none tracking-tight">
          {collection.title}
        </h1>

        {collection.description ? (
          <p className="mx-auto mt-4 max-w-md text-sm leading-6 text-primary">
            {collection.description}
          </p>
        ) : null}
      </header>

      <CollectionProducts
        products={products}
        paginationKey={paginationKey}
        selectedFilters={selectedFilters}
        priceMin={priceMin}
        priceMax={priceMax}
        clearHref={`/collections/${collection.handle}`}
        sort={sort}
        sortOptions={ALL_CATALOG_SORTS.filter(
          (value) => value !== 'for-you' || canPersonalize,
        ).map((value) => ({
          value,
          label: t(CATALOG_SORT_OPTIONS[value].labelKey),
        }))}
      />

      <Analytics.CollectionView
        data={{
          collection: {
            id: collection.id,
            handle: collection.handle,
          },
        }}
      />
    </section>
  );
}

/*
 * These existing fragment names are retained for compatibility
 * with generated types used by other template routes.
 */
const LEGACY_PRODUCT_ITEM_FRAGMENT = `#graphql
  fragment MoneyProductItem on MoneyV2 {
    amount
    currencyCode
  }

  fragment ProductItem on Product {
    id
    handle
    title

    featuredImage {
      id
      altText
      url
      width
      height
    }

    priceRange {
      minVariantPrice {
        ...MoneyProductItem
      }

      maxVariantPrice {
        ...MoneyProductItem
      }
    }
  }
` as const;

const COLLECTION_QUERY = `#graphql
  ${JEWELIETTE_RECOMMENDATION_PRODUCT_FRAGMENT}
  ${JEWELIETTE_CATALOG_FILTER_FRAGMENT}

  query Collection(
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
          ...JewelietteRecommendationProduct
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