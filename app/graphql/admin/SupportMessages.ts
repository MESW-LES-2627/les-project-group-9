// Shopify Admin API document for US-074 messages to the team
// (`support_message` metaobjects, read in the Shopify admin). No Admin codegen
// project exists, so the response is typed by hand in
// app/lib/support/message-store.server.ts.

/** Requires `write_metaobjects`. Selects no field values: they are personal data. */
export const ADMIN_SUPPORT_MESSAGE_CREATE_MUTATION = `
  mutation SupportMessageCreate($metaobject: MetaobjectCreateInput!) {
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
