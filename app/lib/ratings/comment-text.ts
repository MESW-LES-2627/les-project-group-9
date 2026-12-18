/**
 * Comment text rules (US-059), shared by the storefront and the local demo
 * review scripts. No `~/` imports: the scripts load this file with Node's type
 * stripping.
 */

/** Longest comment a shopper can save, in characters (Unicode code points). */
export const MAX_COMMENT_LENGTH = 1000;

// C0/C1 control characters except tab and line feed.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g;

/**
 * Normalises comment text the same way on the client and the server: line
 * breaks become `\n`, control characters are removed and surrounding
 * whitespace is trimmed.
 */
export function normalizeComment(text: string): string {
  return text.replace(/\r\n?/g, '\n').replace(CONTROL_CHARACTERS, '').trim();
}

/** Length as the shopper sees it: an emoji counts as one character. */
export function commentLength(text: string): number {
  return [...text].length;
}

/** Validation code for normalised comment text, or `null` when it can be saved. */
export function commentError(
  text: string,
): 'empty_comment' | 'comment_too_long' | null {
  if (text === '') return 'empty_comment';
  if (commentLength(text) > MAX_COMMENT_LENGTH) return 'comment_too_long';
  return null;
}
