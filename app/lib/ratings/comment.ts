import {isProductGid} from '~/lib/profile/list-schema';
import {commentError, normalizeComment} from './comment-text';
import {isOrderGid} from './rating';

export {
  commentError,
  commentLength,
  MAX_COMMENT_LENGTH,
  normalizeComment,
} from './comment-text';

/** Moderation state of a saved comment (Shopify publishable status). */
export type CommentStatus = 'in_review' | 'published';

export type CommentSubmission = {
  orderId: string;
  productId: string;
  comment: string;
};

export type CommentSubmissionError =
  | 'invalid_payload'
  | 'invalid_order'
  | 'invalid_product'
  | 'empty_comment'
  | 'comment_too_long';

/**
 * Validates the JSON body of a comment submission (US-059). Only the order,
 * product and text are read; identity and the right to comment are resolved
 * on the server.
 */
export function parseCommentSubmission(
  body: unknown,
): {submission: CommentSubmission} | {error: CommentSubmissionError} {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {error: 'invalid_payload'};
  }
  const {orderId, productId, comment} = body as Record<string, unknown>;
  if (!isOrderGid(orderId)) return {error: 'invalid_order'};
  if (!isProductGid(productId)) return {error: 'invalid_product'};
  if (comment !== undefined && comment !== null && typeof comment !== 'string') {
    return {error: 'invalid_payload'};
  }
  const text = normalizeComment(comment ?? '');
  const error = commentError(text);
  if (error) return {error};
  return {submission: {orderId, productId, comment: text}};
}
