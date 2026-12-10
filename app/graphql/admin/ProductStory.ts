// Shopify Admin API documents for the US-079 story script
// (scripts/sync-product-story-model.ts). Same shapes as the care script's
// documents (CareProfiles.ts), checked against the 2026-04 Admin schema. No
// Admin codegen project exists, so the strings carry no `#graphql` tag and
// responses are checked by hand.
//
// Only definitions are read and created. No update, delete, metaobject or
// metafield-value mutation is defined on purpose.

const USER_ERRORS = `userErrors { field message code }`;

/** Requires `read_metaobject_definitions`. */
export const ADMIN_STORY_DEFINITION_QUERY = `
  query StoryDefinition($type: String!) {
    metaobjectDefinitionByType(type: $type) {
      id
      type
      access { storefront }
      capabilities { translatable { enabled } publishable { enabled } }
      fieldDefinitions { key type { name } }
    }
  }
`;

/** Requires `read_products` (product metafield definitions). */
export const ADMIN_STORY_METAFIELD_DEFINITION_QUERY = `
  query StoryMetafieldDefinition($namespace: String!, $key: String!) {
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

/** Requires `write_metaobject_definitions`. */
export const ADMIN_STORY_DEFINITION_CREATE_MUTATION = `
  mutation StoryDefinitionCreate($definition: MetaobjectDefinitionCreateInput!) {
    metaobjectDefinitionCreate(definition: $definition) {
      metaobjectDefinition { id type }
      ${USER_ERRORS}
    }
  }
`;

/** Requires `write_products` (product metafield definitions). */
export const ADMIN_STORY_METAFIELD_DEFINITION_CREATE_MUTATION = `
  mutation StoryMetafieldDefinitionCreate($definition: MetafieldDefinitionInput!) {
    metafieldDefinitionCreate(definition: $definition) {
      createdDefinition { id namespace key }
      ${USER_ERRORS}
    }
  }
`;
