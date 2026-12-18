import type {AdminClient} from '~/lib/ratings/admin-client.server';
import {RatingStoreError} from '~/lib/ratings/admin-client.server';
import {E2E_FEEDBACK_FAILURE} from './feedback-data';

// Stands in for app/lib/ratings/admin-client.server.ts, imported by the US-063
// feedback store, in the E2E build only (see reviews-fixture-plugin.ts). It
// accepts each create like Shopify would and never opens a connection, so no
// test writes to a real store. Feedback containing E2E_FEEDBACK_FAILURE is
// refused, to test the failure path.

export {RatingStoreError, readAdminConfig} from '~/lib/ratings/admin-client.server';

let created = 0;

/** Replaces the real client; needs no credentials. */
export function createAdminClient(): AdminClient {
  return {
    async request<T>(query: string, variables: Record<string, unknown>): Promise<T> {
      if (!query.includes('PrivateEntryCreate')) {
        throw new RatingStoreError('e2e_unexpected_query');
      }
      const {type, fields} = variables.metaobject as {
        type: string;
        fields: Array<{key: string; value: string}>;
      };
      const message = fields.find((field) => field.key === 'message')?.value ?? '';
      if (type !== 'store_feedback' || message.includes(E2E_FEEDBACK_FAILURE)) {
        throw new RatingStoreError('e2e_unavailable');
      }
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
