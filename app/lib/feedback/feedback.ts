import {commentLength, normalizeComment} from '~/lib/ratings/comment-text';
import {isEmailAddress, MAX_EMAIL_LENGTH} from '~/lib/support/message';

export {MAX_EMAIL_LENGTH};

/** Longest feedback a shopper can send, in characters (Unicode code points). */
export const MAX_FEEDBACK_LENGTH = 1000;

/** Largest request body the feedback action reads, in bytes. */
export const MAX_FEEDBACK_BODY_BYTES = 16_384;

/**
 * Form field names of the feedback form. The honeypot has a name that no
 * browser autofill heuristic recognises, so only bots fill it in.
 */
export const FEEDBACK_FIELD = {
  message: 'message',
  email: 'email',
  honeypot: 'jw_ref_code',
} as const;

/** Sends allowed per session within {@link FEEDBACK_WINDOW_MS}. */
export const FEEDBACK_SENDS_PER_WINDOW = 5;
export const FEEDBACK_WINDOW_MS = 60 * 60 * 1000;

/** What is stored for the team: email is `null` when the shopper left none. */
export type FeedbackSubmission = {message: string; email: string | null};

export type FeedbackError =
  | 'invalid_payload'
  | 'empty_message'
  | 'message_too_long'
  | 'invalid_email';

/** Every reason the feedback action can give for not sending. */
export type FeedbackActionError =
  | FeedbackError
  | 'method_not_allowed'
  | 'cross_origin'
  | 'too_many_requests'
  | 'unavailable';

/** What the form gets back when nothing was sent: the code and the shopper's text. */
export type FeedbackActionData = {
  error: FeedbackActionError;
  values: {message: string; email: string};
};

/** The form field an error belongs to, so the form can mark and focus it. */
export function feedbackErrorField(error: string): 'message' | 'email' | null {
  if (error === 'empty_message' || error === 'message_too_long') {
    return 'message';
  }
  return error === 'invalid_email' ? 'email' : null;
}

/** Length of the message as it will be saved (after normalising). */
export function feedbackLength(message: string): number {
  return commentLength(normalizeComment(message));
}

/**
 * Validates and normalises store feedback (US-063). The form runs it before
 * sending, for an immediate message; the server runs it again and decides.
 * Whitespace-only text is empty. The message is checked before the email.
 */
export function parseFeedback(input: {
  message: unknown;
  email?: unknown;
}): {submission: FeedbackSubmission} | {error: FeedbackError} {
  const {message, email} = input;
  if (typeof message !== 'string') return {error: 'invalid_payload'};
  if (email !== undefined && email !== null && typeof email !== 'string') {
    return {error: 'invalid_payload'};
  }

  const text = normalizeComment(message);
  if (!text) return {error: 'empty_message'};
  if (commentLength(text) > MAX_FEEDBACK_LENGTH) {
    return {error: 'message_too_long'};
  }

  const address = (email ?? '').trim();
  if (address && !isEmailAddress(address)) return {error: 'invalid_email'};
  return {submission: {message: text, email: address || null}};
}

/** Prefix of every feedback entry handle. */
export const FEEDBACK_HANDLE_PREFIX = 'feedback-';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * A neutral metaobject handle for one feedback entry: the prefix and a random
 * UUID, so nothing of the message, the email or the time shows in the handle
 * (without one, Shopify derives it from the message). URL-safe and unique per
 * call. `randomId` is for tests only.
 */
export function newFeedbackHandle(randomId: () => string = () => crypto.randomUUID()): string {
  const id = randomId().toLowerCase();
  if (!UUID.test(id)) throw new Error('Feedback handle needs a UUID');
  return `${FEEDBACK_HANDLE_PREFIX}${id}`;
}

/** Whether the hidden honeypot field was filled in (only bots do). */
export function isHoneypotFilled(value: unknown): boolean {
  return typeof value === 'string' && value.trim() !== '';
}

/**
 * The send times (ms) kept in the session that still count, newest last.
 * Anything malformed is ignored, so a tampered or old cookie cannot break the
 * form; the session cookie is signed, so it cannot be forged either.
 */
export function recentFeedbackSends(stored: unknown, now: number): number[] {
  if (!Array.isArray(stored)) return [];
  return stored
    .filter(
      (time): time is number =>
        typeof time === 'number' &&
        Number.isFinite(time) &&
        time <= now &&
        now - time < FEEDBACK_WINDOW_MS,
    )
    .sort((a, b) => a - b)
    .slice(-FEEDBACK_SENDS_PER_WINDOW);
}

/** Whether this session has used up its sends for the current window. */
export function isFeedbackLimitReached(recentSends: number[]): boolean {
  return recentSends.length >= FEEDBACK_SENDS_PER_WINDOW;
}
