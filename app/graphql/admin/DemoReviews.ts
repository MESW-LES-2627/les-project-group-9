// Shopify Admin API documents for the local demo review scripts (US-061,
// docs/demo-reviews.md). Record lookups reuse RatingMetaobjects.ts and
// ReviewComments.ts. There is no upsert or update on purpose: the scripts only
// create missing records and delete the ones in the manifest. No Admin codegen
// project exists, so the strings carry no `#graphql` tag.

const USER_ERRORS = `userErrors { field message code }`;

/** Requires `read_metaobject_definitions`. */
export const ADMIN_REVIEW_DEFINITION_QUERY = `
  query ReviewDefinition($type: String!) {
    metaobjectDefinitionByType(type: $type) {
      id
      type
      access { admin storefront }
      capabilities { publishable { enabled } translatable { enabled } onlineStore { enabled } renderable { enabled } }
      fieldDefinitions {
        key
        required
        type { name }
        validations { name value }
        capabilities { adminFilterable { enabled } }
      }
    }
  }
`;

/** Requires `write_metaobject_definitions`. Adds or deletes one field; the others are not sent. */
export const ADMIN_REVIEW_DEFINITION_UPDATE_MUTATION = `
  mutation ReviewDefinitionUpdate($id: ID!, $definition: MetaobjectDefinitionUpdateInput!) {
    metaobjectDefinitionUpdate(id: $id, definition: $definition) {
      metaobjectDefinition { id }
      ${USER_ERRORS}
    }
  }
`;

/** Requires `read_metaobjects`. Which comments hold a review date (no IDs of people). */
export const ADMIN_REVIEW_DATES_QUERY = `
  query ReviewDates($type: String!, $after: String) {
    metaobjects(type: $type, first: 250, after: $after) {
      nodes { submittedAt: field(key: "submitted_at") { value } }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

/** Requires `write_metaobjects`. */
export const ADMIN_DEMO_RECORD_CREATE_MUTATION = `
  mutation DemoRecordCreate($metaobject: MetaobjectCreateInput!) {
    metaobjectCreate(metaobject: $metaobject) {
      metaobject { id handle }
      ${USER_ERRORS}
    }
  }
`;

/** Requires `write_metaobjects`. */
export const ADMIN_DEMO_RECORD_DELETE_MUTATION = `
  mutation DemoRecordDelete($id: ID!) {
    metaobjectDelete(id: $id) {
      deletedId
      ${USER_ERRORS}
    }
  }
`;

/** Storefront API: product IDs by handle, so no product scope is needed. */
export const STOREFRONT_PRODUCT_ID_QUERY = `
  query DemoReviewProduct($handle: String!) {
    product(handle: $handle) { id }
  }
`;
