import {commentLength, normalizeComment} from '~/lib/ratings/comment';

/** Longest message a shopper can send to the team, in characters. */
export const MAX_SUPPORT_MESSAGE_LENGTH = 1000;
/** Longest valid email address (RFC 5321). */
export const MAX_EMAIL_LENGTH = 254;

/**
 * Reply time promised to shoppers in the confirmation, in business days.
 * The store team must be able to keep it.
 */
export const SUPPORT_REPLY_BUSINESS_DAYS = 2;

export type SupportMessage = {email: string; message: string};

export type SupportMessageError =
  | 'invalid_payload'
  | 'invalid_email'
  | 'empty_message'
  | 'message_too_long';

/** Catches typing mistakes; only a reply can prove that an address works. */
const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;.]+(?:\.[^\s@<>"',;.]+)+$/;

/**
 * Whether a trimmed address looks like an email a reply can go to. Shared by
 * the US-074 messages and the US-063 feedback.
 */
export function isEmailAddress(address: string): boolean {
  return address.length <= MAX_EMAIL_LENGTH && EMAIL.test(address);
}

/**
 * Validates and normalises a message to the team (US-074). Used by the form
 * for early feedback and by the server, which decides.
 */
export function parseSupportMessage(
  body: unknown,
): {submission: SupportMessage} | {error: SupportMessageError} {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {error: 'invalid_payload'};
  }
  const {email, message} = body as Record<string, unknown>;
  if (typeof email !== 'string' || typeof message !== 'string') {
    return {error: 'invalid_payload'};
  }

  const address = email.trim();
  if (!isEmailAddress(address)) {
    return {error: 'invalid_email'};
  }
  const text = normalizeComment(message);
  if (!text) return {error: 'empty_message'};
  if (commentLength(text) > MAX_SUPPORT_MESSAGE_LENGTH) {
    return {error: 'message_too_long'};
  }
  return {submission: {email: address, message: text}};
}
