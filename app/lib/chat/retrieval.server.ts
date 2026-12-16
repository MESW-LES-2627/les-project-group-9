import type {HydrogenRouterContextProvider} from '@shopify/hydrogen';
import {withoutPersonalizationAddon} from '~/lib/personalization-addon';
import type {ChatCandidate} from './types';

type Context = Pick<HydrogenRouterContextProvider, 'storefront'>;

const CHAT_PRODUCTS_QUERY = `#graphql
  query JewelietteChatProducts(
    $country: CountryCode
    $language: LanguageCode
    $term: String!
    $first: Int!
  ) @inContext(country: $country, language: $language) {
    products: search(
      query: $term
      types: [PRODUCT]
      first: $first
      sortKey: RELEVANCE
      unavailableProducts: SHOW
    ) {
      nodes {
        ... on Product {
          id
          title
          handle
          description
          productType
          vendor
          tags
          availableForSale
          featuredImage {
            id
            url
            altText
            width
            height
          }
          priceRange {
            minVariantPrice {
              amount
              currencyCode
            }
            maxVariantPrice {
              amount
              currencyCode
            }
          }
          options(first: 10) {
            name
            optionValues {
              name
            }
          }
        }
      }
    }
  }
` as const;

const MAX_SEARCH_RESULTS = 8;

/**
 * Finds product records for the shopper's search terms using Shopify search in
 * the active language/country. Throws on Storefront API failure so the route
 * can answer with a retryable error rather than "I don't know".
 */
export async function searchChatProducts(
  context: Context,
  query: string,
): Promise<ChatCandidate[]> {
  const {storefront} = context;
  const result = await storefront.query(CHAT_PRODUCTS_QUERY, {
    variables: {
      term: query,
      first: MAX_SEARCH_RESULTS,
      country: storefront.i18n.country,
      language: storefront.i18n.language,
    },
    cache: storefront.CacheShort(),
  });

  const nodes = result.products.nodes.filter(
    (node) => node !== null && node !== undefined,
  );

  return withoutPersonalizationAddon(nodes).map((product) => ({
    id: product.id,
    title: product.title,
    handle: product.handle,
    image: product.featuredImage ?? null,
    price: product.priceRange.minVariantPrice,
    priceMax: product.priceRange.maxVariantPrice,
    availableForSale: product.availableForSale,
    description: product.description,
    productType: product.productType,
    vendor: product.vendor,
    tags: product.tags,
    options: product.options.map((option) => ({
      name: option.name,
      values: option.optionValues.map((value) => value.name),
    })),
  }));
}
