import type {Storefront} from '@shopify/hydrogen';
import {matchesCategory, type ProductCategory} from '~/lib/taxonomy';
import {
  hasApprovedProfile,
  JEWELIETTE_CARE_PROFILE_FRAGMENT,
  resolveProductCare,
  type CareProfileNode,
  type ProductCare,
} from './care';
import {CARE_FALLBACK_SCAN_LIMIT, CARE_PROFILE_TYPE} from './model';

/** The product fields the care section needs. */
export type ProductCareFields = {
  category?: ProductCategory | null;
  careProfile?: {reference?: CareProfileNode | null} | null;
};

/**
 * Resolves a product's care section (US-077). The assigned profile comes with
 * the product query; the general fallback is looked up only when the product
 * has no approved profile. Never throws: a failed lookup shows the
 * contact-for-advice message rather than unapproved or invented advice.
 *
 * Uses the storefront client's cache and `@inContext`, so profile text comes in
 * the active language with Shopify's translation fallback.
 */
export async function loadProductCare(
  storefront: Pick<Storefront, 'query'>,
  product: ProductCareFields,
): Promise<ProductCare> {
  const assigned = product.careProfile?.reference;
  const isWatch = matchesCategory(product.category, 'watches');
  if (hasApprovedProfile(assigned)) {
    return resolveProductCare({assigned, isWatch});
  }

  let fallbacks: CareProfileNode[] = [];
  try {
    const result = await storefront.query(CARE_FALLBACKS_QUERY, {
      variables: {type: CARE_PROFILE_TYPE, first: CARE_FALLBACK_SCAN_LIMIT},
    });
    // Test doubles and failed calls can resolve to nothing.
    fallbacks = result?.metaobjects?.nodes ?? [];
  } catch {
    fallbacks = [];
  }
  return resolveProductCare({assigned, fallbacks, isWatch});
}

// Sorted by id so the oldest approved fallback wins when there are several.
const CARE_FALLBACKS_QUERY = `#graphql
  query JewelietteCareFallbacks(
    $country: CountryCode
    $language: LanguageCode
    $type: String!
    $first: Int!
  ) @inContext(country: $country, language: $language) {
    metaobjects(type: $type, first: $first, sortKey: "id") {
      nodes { ...JewelietteCareProfile }
    }
  }
  ${JEWELIETTE_CARE_PROFILE_FRAGMENT}
` as const;
