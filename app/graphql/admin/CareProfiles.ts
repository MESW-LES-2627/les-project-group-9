// Shopify Admin API documents for the US-077 care script (scripts/sync-care-profiles.ts).
// Argument names checked by introspecting the 2026-04 Admin schema of the store:
// metaobjectDefinitionByType, metafieldDefinitions(ownerType, namespace, key),
// metaobjectByHandle(MetaobjectHandleInput), products, metaobjectDefinitionCreate,
// metafieldDefinitionCreate, metaobjectCreate and metafieldsSet. No Admin codegen
// project exists, so the strings carry no `#graphql` tag and responses are
// checked by hand.
//
// No update or delete mutation is defined on purpose: the script only creates
// what is missing and sets an empty care metafield.

/** Requires `read_metaobject_definitions`. */
export const ADMIN_CARE_DEFINITION_QUERY = `
  query CareDefinition($type: String!) {
    metaobjectDefinitionByType(type: $type) {
      id
      type
      access { storefront }
      capabilities { translatable { enabled } }
      fieldDefinitions { key type { name } }
    }
  }
`;

/** Requires `read_products` (product metafield definitions). */
export const ADMIN_CARE_METAFIELD_DEFINITION_QUERY = `
  query CareMetafieldDefinition($namespace: String!, $key: String!) {
    metafieldDefinitions(first: 5, ownerType: PRODUCT, namespace: $namespace, key: $key) {
      nodes {
        id
        namespace
        key
        type { name }
        access { storefront }
        validations { name value }
      }
    }
  }
`;

/** Requires `read_metaobjects`. */
export const ADMIN_CARE_PROFILE_BY_HANDLE_QUERY = `
  query CareProfileByHandle($handle: MetaobjectHandleInput!) {
    metaobjectByHandle(handle: $handle) {
      id
      handle
      type
    }
  }
`;

/** Requires `read_products`. Every product with its care metafield (handles only). */
export const ADMIN_CARE_PRODUCTS_QUERY = `
  query CareProducts($namespace: String!, $key: String!, $after: String) {
    products(first: 100, after: $after, sortKey: TITLE) {
      nodes {
        id
        handle
        title
        careProfile: metafield(namespace: $namespace, key: $key) {
          value
          reference { ... on Metaobject { id handle type } }
        }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

const USER_ERRORS = `userErrors { field message code }`;

/** Requires `write_metaobject_definitions`. */
export const ADMIN_CARE_DEFINITION_CREATE_MUTATION = `
  mutation CareDefinitionCreate($definition: MetaobjectDefinitionCreateInput!) {
    metaobjectDefinitionCreate(definition: $definition) {
      metaobjectDefinition { id type }
      ${USER_ERRORS}
    }
  }
`;

/** Requires `write_products` (product metafield definitions). */
export const ADMIN_CARE_METAFIELD_DEFINITION_CREATE_MUTATION = `
  mutation CareMetafieldDefinitionCreate($definition: MetafieldDefinitionInput!) {
    metafieldDefinitionCreate(definition: $definition) {
      createdDefinition { id namespace key }
      ${USER_ERRORS}
    }
  }
`;

/** Requires `write_metaobjects`. */
export const ADMIN_CARE_PROFILE_CREATE_MUTATION = `
  mutation CareProfileCreate($metaobject: MetaobjectCreateInput!) {
    metaobjectCreate(metaobject: $metaobject) {
      metaobject { id handle }
      ${USER_ERRORS}
    }
  }
`;

/** Requires `write_products`. Only the care metafield of products listed in assignments.json. */
export const ADMIN_CARE_ASSIGN_MUTATION = `
  mutation CareAssign($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      metafields { id key namespace value }
      ${USER_ERRORS}
    }
  }
`;
