import {
  createAdminClient,
  type AdminClient,
  type RatingStoreEnv,
} from '~/lib/ratings/admin-client.server';
import {createPrivateEntry} from '~/lib/ratings/private-entry.server';
import type {SupportMessage} from './message';

/** Metaobject definition type that holds the messages (docs/chatbot.md → Shopify setup). */
export const SUPPORT_MESSAGE_METAOBJECT_TYPE = 'support_message';

/** Persistence boundary for messages to the store team. */
export interface SupportMessageStore {
  /**
   * Saves a message for the team. `language` is the language to reply in.
   * @throws when Shopify did not confirm the save.
   */
  save(message: SupportMessage, language: string): Promise<void>;
}

/** Creates the Shopify-backed store, or `null` when the Admin API is not configured. */
export function createSupportMessageStore(
  env: RatingStoreEnv,
): SupportMessageStore | null {
  const client = createAdminClient(env);
  return client ? new ShopifySupportMessageStore(client) : null;
}

/** Messages as private `support_message` metaobjects, one per message. */
class ShopifySupportMessageStore implements SupportMessageStore {
  constructor(private readonly client: AdminClient) {}

  async save({email, message}: SupportMessage, language: string) {
    await createPrivateEntry(
      this.client,
      {
        type: SUPPORT_MESSAGE_METAOBJECT_TYPE,
        fields: [
          {key: 'email', value: email},
          {key: 'message', value: message},
          {key: 'language', value: language},
        ],
      },
      'supportMessageCreate',
    );
  }
}
