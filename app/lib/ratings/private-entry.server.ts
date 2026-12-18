import {ADMIN_PRIVATE_ENTRY_CREATE_MUTATION} from '~/graphql/admin/PrivateEntries';
import {
  logUserErrors,
  RatingStoreError,
  type AdminClient,
  type AdminUserError,
} from './admin-client.server';

/**
 * A private metaobject entry: its type and field values by key. Without a
 * `handle`, Shopify derives one from the display name field.
 */
export type PrivateEntry = {
  type: string;
  fields: Array<{key: string; value: string}>;
  handle?: string;
};

/** Error code when Shopify refused an explicit handle because it is in use. */
export const HANDLE_TAKEN = 'handle_taken';

/**
 * Creates one metaobject entry that only the team reads in the Shopify admin
 * (messages and feedback from shoppers). `operation` names the call in the
 * logs, which carry only error codes and field paths, never values.
 * @throws RatingStoreError when Shopify did not confirm the save: with the
 * code {@link HANDLE_TAKEN} when an explicit handle was refused as taken,
 * otherwise `save_rejected`.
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

  const userErrors = metaobjectCreate?.userErrors ?? [];
  logUserErrors(operation, userErrors);
  if (!metaobjectCreate?.metaobject) {
    const taken =
      entry.handle !== undefined && userErrors.some((error) => error.code === 'TAKEN');
    throw new RatingStoreError(taken ? HANDLE_TAKEN : 'save_rejected');
  }
}
