import {data} from 'react-router';
import type {Route} from './+types/api.chat';
import {
  answerProductQuestion,
  ChatUnavailableError,
} from '~/lib/chat/chat.server';
import {normalizeQuestion} from '~/lib/chat/question';
import type {ChatReply} from '~/lib/chat/types';

const NO_STORE = {
  'Cache-Control': 'private, no-store',
  Vary: 'Cookie, Accept-Language',
} as const;

const MAX_BODY_LENGTH = 4096;

function invalid(error: string, status = 400) {
  return data({error}, {status, headers: NO_STORE});
}

function methodNotAllowed() {
  return data(
    {error: 'method-not-allowed'},
    {status: 405, headers: {...NO_STORE, Allow: 'POST'}},
  );
}

/** Questions are sent with POST only; there is nothing to read here. */
export function loader() {
  return methodNotAllowed();
}

export async function action({request, context}: Route.ActionArgs) {
  if (request.method !== 'POST') return methodNotAllowed();

  const raw = await request.text().catch(() => '');
  if (!raw || raw.length > MAX_BODY_LENGTH) return invalid('invalid-message');

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return invalid('invalid-json');
  }

  const message =
    body && typeof body === 'object' && !Array.isArray(body)
      ? normalizeQuestion((body as {message?: unknown}).message)
      : null;
  if (!message) return invalid('invalid-message');

  try {
    const reply: ChatReply = await answerProductQuestion({
      question: message,
      context,
    });
    return data(reply, {headers: NO_STORE});
  } catch (error) {
    if (!(error instanceof ChatUnavailableError)) {
      console.error(
        '[chat] Request failed:',
        error instanceof Error ? error.name : 'unknown',
      );
    }
    return invalid('unavailable', 503);
  }
}
