import {ADMIN_PRIVATE_ENTRY_CREATE_MUTATION} from '~/graphql/admin/PrivateEntries';
import {
  logUserErrors,
  RatingStoreError,
  type AdminClient,
  type AdminUserError,
} from './admin-client.server';

/** A private metaobject entry: its type and field values by key. */
export type PrivateEntry = {
  type: string;
  fields: Array<{key: string; value: string}>;
};

/**
 * Creates one metaobject entry that only the team reads in the Shopify admin
 * (messages and feedback from shoppers). `operation` names the call in the
 * logs, which carry only error codes and field paths, never values.
 * @throws RatingStoreError when Shopify did not confirm the save.
 */
export async function createPrivateEntry(
  client: AdminClient,
  entry: PrivateEntry,
  operation: string,
): Promise<void> {
  const {metaobjectCreate} = await client.request<{
    metaobjectCreate: {
      metaobject: {id: string} | null;
      userErrors: AdminUserError[];
    } | null;
  }>(ADMIN_PRIVATE_ENTRY_CREATE_MUTATION, {metaobject: entry});

  logUserErrors(operation, metaobjectCreate?.userErrors ?? []);
  if (!metaobjectCreate?.metaobject) {
    throw new RatingStoreError('save_rejected');
  }
}
