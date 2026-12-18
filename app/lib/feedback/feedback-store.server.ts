// A relative path, like the reviews loader's, so that the E2E build can swap
// exactly this import for a fake (docs/testing.md → Review and feedback fixture).
import {
  createAdminClient,
  type AdminClient,
  type RatingStoreEnv,
} from '../ratings/admin-client.server';
import {RatingStoreError} from '~/lib/ratings/admin-client.server';
import {createPrivateEntry, HANDLE_TAKEN} from '~/lib/ratings/private-entry.server';
import {newFeedbackHandle, type FeedbackSubmission} from './feedback';

/** Metaobject definition type that holds the feedback (docs/feedback.md → Shopify setup). */
export const STORE_FEEDBACK_METAOBJECT_TYPE = 'store_feedback';

/** Triage state written on creation; the team moves it to `in_progress` and `done`. */
export const NEW_FEEDBACK_STATUS = 'new';

/** Persistence boundary for store feedback. */
export interface FeedbackStore {
  /**
   * Saves one piece of feedback for the team.
   * @throws when Shopify did not confirm the save.
   */
  save(
    feedback: FeedbackSubmission,
    meta: {language: string; submittedAt: Date},
  ): Promise<void>;
}

/** Create attempts per save: a taken handle is retried once with a new one. */
const SAVE_ATTEMPTS = 2;

/** Creates the Shopify-backed store, or `null` when the Admin API is not configured. */
export function createFeedbackStore(env: RatingStoreEnv): FeedbackStore | null {
  const client = createAdminClient(env);
  return client ? new ShopifyFeedbackStore(client) : null;
}

/**
 * Feedback as private `store_feedback` metaobjects, one per submission, each
 * under a neutral random handle (`feedback-<uuid>`). The display name in the
 * admin is still the message field of the definition.
 */
class ShopifyFeedbackStore implements FeedbackStore {
  constructor(private readonly client: AdminClient) {}

  async save(
    {message, email}: FeedbackSubmission,
    {language, submittedAt}: {language: string; submittedAt: Date},
  ) {
    const fields = [
      {key: 'message', value: message},
      {key: 'language', value: language},
      {key: 'submitted_at', value: submittedAt.toISOString()},
      {key: 'status', value: NEW_FEEDBACK_STATUS},
    ];
    // An optional field is left out rather than sent empty.
    if (email) fields.splice(1, 0, {key: 'email', value: email});

    for (let attempt = 1; ; attempt++) {
      try {
        await createPrivateEntry(
          this.client,
          {type: STORE_FEEDBACK_METAOBJECT_TYPE, handle: newFeedbackHandle(), fields},
          'storeFeedbackCreate',
        );
        return;
      } catch (error) {
        const taken = error instanceof RatingStoreError && error.code === HANDLE_TAKEN;
        if (!taken || attempt >= SAVE_ATTEMPTS) throw error;
      }
    }
  }
}
