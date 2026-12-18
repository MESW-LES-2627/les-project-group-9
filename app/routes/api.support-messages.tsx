import {data} from 'react-router';
import type {Route} from './+types/api.support-messages';
import {toAppLocale} from '~/lib/i18n';
import {NO_STORE} from '~/lib/profile/operation.server';
import {RatingStoreError} from '~/lib/ratings/admin-client.server';
import {isSameOriginRequest} from '~/lib/request-origin.server';
import {parseSupportMessage, type SupportMessageError} from '~/lib/support/message';
import {createSupportMessageStore} from '~/lib/support/message-store.server';

/** Status of each error code of `POST /api/support-messages`. */
const ERROR_STATUS = {
  method_not_allowed: 405,
  cross_origin: 403,
  invalid_json: 400,
  invalid_payload: 400,
  invalid_email: 400,
  empty_message: 400,
  message_too_long: 400,
  unavailable: 503,
} as const satisfies Record<SupportMessageError, number> & Record<string, number>;

type ErrorCode = keyof typeof ERROR_STATUS;

/** Response body of `POST /api/support-messages`. */
export type SupportMessageActionData = {sent: true} | {error: ErrorCode};

/** Room for the longest email and message, even if every character is escaped. */
const MAX_BODY_LENGTH = 16_384;

function fail(error: ErrorCode) {
  return data<SupportMessageActionData>(
    {error},
    {
      status: ERROR_STATUS[error],
      headers:
        error === 'method_not_allowed' ? {...NO_STORE, Allow: 'POST'} : NO_STORE,
    },
  );
}

/**
 * `POST /api/support-messages` with JSON `{email, message}` (US-074). Saves a
 * shopper's message for the store team; no login needed. Answers `sent` only
 * after Shopify confirmed the save. The email and message are never logged.
 */
export async function action({request, context}: Route.ActionArgs) {
  if (request.method !== 'POST') return fail('method_not_allowed');
  if (!isSameOriginRequest(request)) return fail('cross_origin');

  const raw = await request.text().catch(() => '');
  if (raw.length > MAX_BODY_LENGTH) return fail('invalid_payload');
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail('invalid_json');
  }
  const parsed = parseSupportMessage(body);
  if ('error' in parsed) return fail(parsed.error);

  const store = createSupportMessageStore(context.env);
  if (!store) return fail('unavailable');
  try {
    await store.save(
      parsed.submission,
      toAppLocale(context.storefront.i18n).tag,
    );
  } catch (error) {
    console.error(
      '[support] Message not saved:',
      error instanceof RatingStoreError ? error.code : 'unknown',
    );
    return fail('unavailable');
  }
  return data<SupportMessageActionData>(
    {sent: true},
    {status: 201, headers: NO_STORE},
  );
}

/** Messages are sent with POST only; there is nothing to read here. */
export function loader() {
  return fail('method_not_allowed');
}
