import {data, redirect, useActionData, useLoaderData} from 'react-router';
import type {Route} from './+types/feedback';
import {FeedbackForm} from '~/components/feedback/FeedbackForm';
import {FeedbackSent} from '~/components/feedback/FeedbackSent';
import {
  FEEDBACK_FIELD,
  isFeedbackLimitReached,
  isHoneypotFilled,
  MAX_FEEDBACK_BODY_BYTES,
  parseFeedback,
  recentFeedbackSends,
  type FeedbackActionData,
  type FeedbackActionError,
} from '~/lib/feedback/feedback';
import {createFeedbackStore} from '~/lib/feedback/feedback-store.server';
import {toAppLocale, translatorFromMatches, useTranslation} from '~/lib/i18n';
import {NO_STORE} from '~/lib/profile/operation.server';
import {RatingStoreError} from '~/lib/ratings/admin-client.server';
import {isSameOriginRequest} from '~/lib/request-origin.server';

/** Session keys: send times for the cooldown, and the one-time confirmation. */
const SENDS_KEY = 'feedbackSends';
const SENT_KEY = 'feedbackSent';

/** Status of each error code of `POST /feedback`. */
const ERROR_STATUS = {
  method_not_allowed: 405,
  cross_origin: 403,
  invalid_payload: 400,
  empty_message: 400,
  message_too_long: 400,
  invalid_email: 400,
  too_many_requests: 429,
  unavailable: 503,
} as const satisfies Record<FeedbackActionError, number>;

export const meta: Route.MetaFunction = ({matches}) => [
  {title: `${translatorFromMatches(matches)('feedback.title')} | Jeweliette`},
];

// The page shows a per-session confirmation and echoes rejected text.
export const headers: Route.HeadersFunction = () => NO_STORE;

/** Shows the confirmation once after a send (post-redirect-get), else the form. */
export async function loader({context}: Route.LoaderArgs) {
  const sent = context.session.get(SENT_KEY) === true;
  if (sent) context.session.unset(SENT_KEY);
  return data({sent}, {headers: NO_STORE});
}

/**
 * `POST /feedback`, a URL-encoded form (US-063), from the page with or without
 * JavaScript. Saves the feedback as a private `store_feedback` metaobject and
 * redirects back to the page, which then confirms it once. No login needed.
 * Only error codes are logged: never the message, the email or Shopify's text.
 */
export async function action({request, context}: Route.ActionArgs) {
  const fail = (error: FeedbackActionError, values = {message: '', email: ''}) =>
    data<FeedbackActionData>(
      {error, values},
      {
        status: ERROR_STATUS[error],
        headers:
          error === 'method_not_allowed'
            ? {...NO_STORE, Allow: 'POST'}
            : NO_STORE,
      },
    );

  if (request.method !== 'POST') return fail('method_not_allowed');
  if (!isSameOriginRequest(request)) return fail('cross_origin');
  const type = request.headers.get('Content-Type') ?? '';
  if (!type.toLowerCase().startsWith('application/x-www-form-urlencoded')) {
    return fail('invalid_payload');
  }
  const declared = Number(request.headers.get('Content-Length') ?? 0);
  if (declared > MAX_FEEDBACK_BODY_BYTES) return fail('invalid_payload');
  const raw = await request.text().catch(() => null);
  if (raw === null || new TextEncoder().encode(raw).length > MAX_FEEDBACK_BODY_BYTES) {
    return fail('invalid_payload');
  }

  const form = new URLSearchParams(raw);
  const message = form.get(FEEDBACK_FIELD.message);
  const email = form.get(FEEDBACK_FIELD.email) ?? '';
  const values = {message: message ?? '', email};
  const now = Date.now();
  const sends = recentFeedbackSends(context.session.get(SENDS_KEY), now);
  const confirm = () => {
    context.session.set(SENDS_KEY, [...sends, now]);
    context.session.set(SENT_KEY, true);
    return redirect('/feedback', {status: 303, headers: NO_STORE});
  };

  // A bot that filled the hidden field gets the normal answer and saves nothing.
  if (isHoneypotFilled(form.get(FEEDBACK_FIELD.honeypot))) return confirm();

  const parsed = parseFeedback({message, email});
  if ('error' in parsed) return fail(parsed.error, values);
  if (isFeedbackLimitReached(sends)) return fail('too_many_requests', values);

  const store = createFeedbackStore(context.env);
  if (!store) return fail('unavailable', values);
  try {
    await store.save(parsed.submission, {
      language: toAppLocale(context.storefront.i18n).code,
      submittedAt: new Date(now),
    });
  } catch (error) {
    console.error(
      '[feedback] Not saved:',
      error instanceof RatingStoreError ? error.code : 'unknown',
    );
    return fail('unavailable', values);
  }
  return confirm();
}

export default function FeedbackPage() {
  const {sent} = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const t = useTranslation();

  return (
    <section className="mx-auto max-w-[1400px] px-[4vw] pb-20 pt-10 tablet:pt-14">
      <header className="mx-auto max-w-xl text-center">
        <p className="text-[11px] uppercase tracking-[0.2em] text-primary">
          {t('feedback.eyebrow')}
        </p>
        <h1 className="mt-3 font-display text-[clamp(2.25rem,4vw,3.5rem)] leading-none">
          {t('feedback.title')}
        </h1>
        <p className="mt-5 text-sm leading-7 text-primary">
          {t('feedback.intro')}
        </p>
      </header>
      <div className="mx-auto mt-10 max-w-xl">
        {sent ? (
          <FeedbackSent />
        ) : (
          <FeedbackForm result={actionData && 'error' in actionData ? actionData : null} />
        )}
      </div>
    </section>
  );
}
