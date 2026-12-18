// A relative path, like the reviews loader's, so that the E2E build can swap
// exactly this import for a fake (docs/testing.md → Review and feedback fixture).
import {
  createAdminClient,
  type AdminClient,
  type RatingStoreEnv,
} from '../ratings/admin-client.server';
import {createPrivateEntry} from '~/lib/ratings/private-entry.server';
import type {FeedbackSubmission} from './feedback';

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

/** Creates the Shopify-backed store, or `null` when the Admin API is not configured. */
export function createFeedbackStore(env: RatingStoreEnv): FeedbackStore | null {
  const client = createAdminClient(env);
  return client ? new ShopifyFeedbackStore(client) : null;
}

/** Feedback as private `store_feedback` metaobjects, one per submission. */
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

    await createPrivateEntry(
      this.client,
      {type: STORE_FEEDBACK_METAOBJECT_TYPE, fields},
      'storeFeedbackCreate',
    );
  }
}
