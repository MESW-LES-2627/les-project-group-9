import type {AdminClient} from '~/lib/ratings/admin-client.server';
import {RatingStoreError} from '~/lib/ratings/admin-client.server';
import {
  E2E_FEEDBACK_FAILURE,
  E2E_FEEDBACK_HANDLE,
  E2E_FEEDBACK_HANDLE_TAKEN_ONCE,
} from './feedback-data';

// Stands in for app/lib/ratings/admin-client.server.ts, imported by the US-063
// feedback store, in the E2E build only (see reviews-fixture-plugin.ts). It
// accepts each create like Shopify would and never opens a connection, so no
// test writes to a real store. A create without a neutral handle is refused,
// so the E2E flow also proves the handle. Markers in the message test the
// failure path and the retry after a taken handle (see feedback-data.ts).

export {RatingStoreError, readAdminConfig} from '~/lib/ratings/admin-client.server';

let created = 0;
const usedHandles = new Set<string>();
const takenOnce = new Set<string>();

/** Replaces the real client; needs no credentials. */
export function createAdminClient(): AdminClient {
  return {
    async request<T>(query: string, variables: Record<string, unknown>): Promise<T> {
      if (!query.includes('PrivateEntryCreate')) {
        throw new RatingStoreError('e2e_unexpected_query');
      }
      const {type, handle, fields} = variables.metaobject as {
        type: string;
        handle?: string;
        fields: Array<{key: string; value: string}>;
      };
      const message = fields.find((field) => field.key === 'message')?.value ?? '';
      if (
        type !== 'store_feedback' ||
        !handle ||
        !E2E_FEEDBACK_HANDLE.test(handle) ||
        message.includes(E2E_FEEDBACK_FAILURE)
      ) {
        throw new RatingStoreError('e2e_unavailable');
      }
      const firstTry = message.includes(E2E_FEEDBACK_HANDLE_TAKEN_ONCE) && !takenOnce.has(message);
      if (firstTry || usedHandles.has(handle)) {
        takenOnce.add(message);
        return {
          metaobjectCreate: {
            metaobject: null,
            userErrors: [{field: ['metaobject', 'handle'], code: 'TAKEN', message: 'taken'}],
          },
        } as T;
      }
      usedHandles.add(handle);
      created += 1;
      return {
        metaobjectCreate: {
          metaobject: {id: `gid://shopify/Metaobject/e2e-${created}`},
          userErrors: [],
        },
      } as T;
    },
  };
}
