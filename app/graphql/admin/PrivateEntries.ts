// Shopify Admin API document for private entries that shoppers send to the
// team: US-074 `support_message` and US-063 `store_feedback` metaobjects, read
// in the Shopify admin. No Admin codegen project exists, so the response is
// typed by hand in app/lib/ratings/private-entry.server.ts.

/** Requires `write_metaobjects`. Selects no field values: they are personal data. */
export const ADMIN_PRIVATE_ENTRY_CREATE_MUTATION = `
  mutation PrivateEntryCreate($metaobject: MetaobjectCreateInput!) {
    metaobjectCreate(metaobject: $metaobject) {
      metaobject {
        id
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`;
