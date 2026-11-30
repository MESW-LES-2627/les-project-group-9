import type {HydrogenRouterContextProvider} from '@shopify/hydrogen';
import type {JewelietteRecommendationProductFragment} from 'storefrontapi.generated';
import {
  JEWELIETTE_RECOMMENDATION_PRODUCT_FRAGMENT,
  type CatalogProductWithTraits,
} from '~/lib/jeweliette-catalog';
import {HIDE_PERSONALIZATION_ADDON_QUERY} from '~/lib/personalization-addon';

type Context = Pick<HydrogenRouterContextProvider, 'storefront'>;

const RECOMMENDATION_CANDIDATES_QUERY = `#graphql
  ${JEWELIETTE_RECOMMENDATION_PRODUCT_FRAGMENT}
  query JewelietteRecommendationCandidates(
    $country: CountryCode
    $language: LanguageCode
    $productQuery: String
  ) @inContext(country: $country, language: $language) {
    products(first: 250, sortKey: BEST_SELLING, query: $productQuery) {
      nodes {
        ...JewelietteRecommendationProduct
      }
    }
  }
` as const;

export async function getRecommendationCandidates(
  context: Context,
): Promise<CatalogProductWithTraits[]> {
  const {products} = await context.storefront.query(
    RECOMMENDATION_CANDIDATES_QUERY,
    {
      cache: context.storefront.CacheShort(),
      variables: {productQuery: HIDE_PERSONALIZATION_ADDON_QUERY},
    },
  );

  return products.nodes.filter(
    (
      product: JewelietteRecommendationProductFragment | null,
    ): product is JewelietteRecommendationProductFragment => product !== null,
  );
}
