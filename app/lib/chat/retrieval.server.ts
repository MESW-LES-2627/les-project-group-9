import type {HydrogenRouterContextProvider} from '@shopify/hydrogen';
import {
  HIDE_PERSONALIZATION_ADDON_QUERY,
  withoutPersonalizationAddon,
} from '~/lib/personalization-addon';
import type {ChatCandidate} from './types';

type Context = Pick<HydrogenRouterContextProvider, 'storefront'>;

const CHAT_PRODUCT_FRAGMENT = `#graphql
  fragment JewelietteChatProduct on Product {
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
` as const;

const CHAT_PRODUCTS_QUERY = `#graphql
  ${CHAT_PRODUCT_FRAGMENT}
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
          ...JewelietteChatProduct
        }
      }
    }
  }
` as const;

const BEST_SELLING_CHAT_PRODUCTS_QUERY = `#graphql
  ${CHAT_PRODUCT_FRAGMENT}
  query JewelietteBestSellingChatProducts(
    $country: CountryCode
    $language: LanguageCode
    $productQuery: String
    $first: Int!
  ) @inContext(country: $country, language: $language) {
    products(
      first: $first
      sortKey: BEST_SELLING
      query: $productQuery
    ) {
      nodes {
        ...JewelietteChatProduct
      }
    }
  }
` as const;

const MAX_SEARCH_RESULTS = 8;

type ProductNode = {
  id: string;
  title: string;
  handle: string;
  description: string;
  productType: string;
  vendor: string;
  tags: readonly string[];
  availableForSale: boolean;
  featuredImage?:
    | {
        id?: string | null;
        url: string;
        altText?: string | null;
        width?: number | null;
        height?: number | null;
      }
    | null;
  priceRange: {
    minVariantPrice: {amount: string; currencyCode: string};
    maxVariantPrice: {amount: string; currencyCode: string};
  };
  options: Array<{
    name: string;
    optionValues: Array<{name: string}>;
  }>;
};

function toCandidates(
  nodes: ReadonlyArray<ProductNode | null | undefined>,
): ChatCandidate[] {
  const present = nodes.filter(
    (node): node is ProductNode => node !== null && node !== undefined,
  );
  return withoutPersonalizationAddon(present).map((product) => ({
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

  return toCandidates(result.products.nodes);
}

/**
 * Loads the store's best-selling products for ranking questions such as
 * "what's the top selling item?". The Storefront API returns them in
 * best-selling order and the personalization charge is excluded.
 */
export async function getBestSellingChatProducts(
  context: Context,
): Promise<ChatCandidate[]> {
  const {storefront} = context;
  const result = await storefront.query(BEST_SELLING_CHAT_PRODUCTS_QUERY, {
    variables: {
      first: MAX_SEARCH_RESULTS,
      productQuery: HIDE_PERSONALIZATION_ADDON_QUERY,
      country: storefront.i18n.country,
      language: storefront.i18n.language,
    },
    cache: storefront.CacheShort(),
  });

  return toCandidates(result.products.nodes);
}
