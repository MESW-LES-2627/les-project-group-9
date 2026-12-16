import {
  ADMIN_COMMENT_UPSERT_MUTATION,
  ADMIN_PRODUCT_COMMENTS_QUERY,
  adminCommentsByHandleQuery,
} from '~/graphql/admin/ReviewComments';
import type {AccessTokenCache} from './admin-token.server';
import {
  createAdminClient,
  fieldMap,
  logUserErrors,
  productFieldQuery,
  RatingStoreError,
  type AdminClient,
  type AdminUserError,
  type MetaobjectNode,
  type RatingStoreEnv,
} from './admin-client.server';
import {
  commentError,
  type CommentStatus,
} from './comment';
import {commentHandle, isRatingValue, type RatingKey} from './rating';
import {fieldsMatchKey, readByHandles} from './rating-store.server';
import {
  COMMENT_METAOBJECT_TYPE,
  isDemoRecord,
  SUBMITTED_AT_FIELD,
} from './review-model';

export {COMMENT_METAOBJECT_TYPE} from './review-model';

/**
 * Pages of 250 comments read for a product page. Beyond them, the least
 * recently updated comments are not listed.
 */
export const MAX_COMMENT_PAGES = 4;

/** The signed-in customer's own comment, as the order page shows it. */
export type StoredComment = {
  text: string;
  status: CommentStatus;
};

/** A published comment as shown to every shopper: no customer or order IDs. */
export type PublicComment = {
  rating: number;
  text: string;
  /**
   * ISO date of the review: `submitted_at` when the record has it, otherwise
   * the last edit (the version that was published).
   */
  date: string;
  /** `example` for demo reviews, which no real customer wrote (US-061). */
  source: 'buyer' | 'example';
};

/** Persistence boundary for rating comments. */
export interface CommentStore {
  /** Reads the customer's comment for each key, in order (`null` when none). */
  findComments(keys: RatingKey[]): Promise<Array<StoredComment | null>>;
  /**
   * Creates or replaces the comment for a rating and sends it (back) to
   * review: it is saved as a draft until the team publishes it.
   */
  saveComment(key: RatingKey, rating: number, text: string): Promise<StoredComment>;
  /** A product's published comments, newest first (ties by record ID). */
  listPublished(productId: string): Promise<PublicComment[]>;
}

/** Creates the Shopify-backed comment store, or `null` when it is not configured. */
export function createCommentStore(
  env: RatingStoreEnv,
  fetchImpl: typeof fetch = fetch,
  tokenCache?: AccessTokenCache,
): CommentStore | null {
  const client = createAdminClient(env, fetchImpl, tokenCache);
  return client ? new ShopifyCommentStore(client) : null;
}

/**
 * Comments as private `product_review_comment` metaobjects with Shopify's
 * active/draft status as the review state: every save writes DRAFT, the team
 * sets ACTIVE in the Shopify admin, and only ACTIVE comments are public.
 */
export class ShopifyCommentStore implements CommentStore {
  constructor(private readonly client: AdminClient) {}

  async findComments(keys: RatingKey[]): Promise<Array<StoredComment | null>> {
    const handles = await Promise.all(keys.map(commentHandle));
    const nodes = await readByHandles(
      this.client,
      COMMENT_METAOBJECT_TYPE,
      handles,
      adminCommentsByHandleQuery,
    );
    return nodes.map((node, index) =>
      node ? toStoredComment(node, handles[index], keys[index]) : null,
    );
  }

  async saveComment(
    key: RatingKey,
    rating: number,
    text: string,
  ): Promise<StoredComment> {
    if (!isRatingValue(rating) || commentError(text)) {
      throw new RatingStoreError('invalid_comment');
    }
    const handle = await commentHandle(key);
    const data = await this.client.request<{
      metaobjectUpsert: {
        metaobject: MetaobjectNode | null;
        userErrors: AdminUserError[];
      } | null;
    }>(ADMIN_COMMENT_UPSERT_MUTATION, {
      handle: {type: COMMENT_METAOBJECT_TYPE, handle},
      metaobject: {
        fields: [
          {key: 'customer_id', value: key.customerId},
          {key: 'order_id', value: key.orderId},
          {key: 'product_id', value: key.productId},
          {key: 'rating', value: String(rating)},
          {key: 'comment', value: text},
        ],
        capabilities: {publishable: {status: 'DRAFT'}},
      },
    });

    logUserErrors('metaobjectUpsert', data.metaobjectUpsert?.userErrors ?? []);
    const saved = data.metaobjectUpsert?.metaobject;
    if (!saved) throw new RatingStoreError('save_rejected');
    const comment = toStoredComment(saved, handle, key);
    // An edit must never stay public before the team reviews it again.
    if (comment.status !== 'in_review' || comment.text !== text) {
      throw new RatingStoreError('save_mismatch');
    }
    return comment;
  }

  async listPublished(productId: string): Promise<PublicComment[]> {
    const comments: ListedComment[] = [];
    let after: string | null = null;
    for (let page = 0; page < MAX_COMMENT_PAGES; page++) {
      const data: {
        metaobjects: {
          nodes: MetaobjectNode[];
          pageInfo: {hasNextPage: boolean; endCursor: string | null};
        };
      } = await this.client.request(ADMIN_PRODUCT_COMMENTS_QUERY, {
        type: COMMENT_METAOBJECT_TYPE,
        query: productFieldQuery(productId),
        after,
      });
      for (const node of data.metaobjects.nodes) {
        const comment = toPublicComment(node, productId);
        if (comment) comments.push({id: node.id, comment});
      }
      const {hasNextPage, endCursor} = data.metaobjects.pageInfo;
      if (!hasNextPage || !endCursor) return newestFirst(comments);
      after = endCursor;
    }
    console.warn('[ratings] a product has more comments than the page limit reads');
    return newestFirst(comments);
  }
}

type ListedComment = {id: string; comment: PublicComment};

/**
 * Sorts by date, newest first. Shopify sorts by `updatedAt`, which is not the
 * shown date when a record has `submitted_at`. Equal dates are ordered by
 * record ID, so the list is the same on every load; the ID is then dropped.
 */
function newestFirst(comments: ListedComment[]): PublicComment[] {
  return comments
    .map((entry) => ({...entry, time: Date.parse(entry.comment.date)}))
    .sort((a, b) => b.time - a.time || (a.id < b.id ? -1 : 1))
    .map(({comment}) => comment);
}

/**
 * `submitted_at` as an ISO date, or `null` when it is missing or invalid.
 * Shopify date-times may come without an offset and are then in UTC.
 */
function submittedAt(value: string | null | undefined): string | null {
  if (!value) return null;
  const time = Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value}Z`);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

function statusOf(node: MetaobjectNode): CommentStatus {
  return node.capabilities?.publishable?.status === 'ACTIVE'
    ? 'published'
    : 'in_review';
}

function toStoredComment(
  node: MetaobjectNode,
  handle: string,
  key: RatingKey,
): StoredComment {
  const fields = fieldMap(node);
  const text = fields.get('comment');
  if (node.handle !== handle || !fieldsMatchKey(fields, key) || !text) {
    throw new RatingStoreError('record_mismatch');
  }
  return {text, status: statusOf(node)};
}

/**
 * A published comment for the product page, or `null` for drafts and for
 * records that do not belong to the product or are incomplete (skipped, so
 * one bad entry does not hide the others).
 */
function toPublicComment(
  node: MetaobjectNode,
  productId: string,
): PublicComment | null {
  if (statusOf(node) !== 'published') return null;
  const fields = fieldMap(node);
  const rating = Number(fields.get('rating'));
  const text = fields.get('comment');
  if (
    fields.get('product_id') !== productId ||
    !isRatingValue(rating) ||
    !text ||
    !node.updatedAt
  ) {
    return null;
  }
  return {
    rating,
    text,
    date: submittedAt(fields.get(SUBMITTED_AT_FIELD)) ?? node.updatedAt,
    source: isDemoRecord({
      customerId: fields.get('customer_id'),
      orderId: fields.get('order_id'),
    })
      ? 'example'
      : 'buyer',
  };
}
