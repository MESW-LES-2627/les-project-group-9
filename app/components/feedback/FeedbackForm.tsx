import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {Form, Link, useNavigation} from 'react-router';
import {useTranslation} from '~/lib/i18n';
import {
  FEEDBACK_FIELD,
  feedbackErrorField,
  feedbackLength,
  MAX_EMAIL_LENGTH,
  MAX_FEEDBACK_LENGTH,
  parseFeedback,
  type FeedbackActionData,
  type FeedbackActionError,
} from '~/lib/feedback/feedback';

const FIELD =
  'w-full border border-line bg-paper px-3 text-sm text-ink outline-none focus:border-ink aria-[invalid=true]:border-red-700';

type FeedbackFormProps = {
  /** The action's answer when nothing was sent; `null` on a fresh page. */
  result: FeedbackActionData | null;
};

/**
 * Store feedback form (US-063). A plain form posting to `/feedback`, so it
 * works without JavaScript; with JavaScript the same rules run before sending,
 * so an empty message is caught at once and nothing is posted.
 */
export function FeedbackForm({result}: FeedbackFormProps) {
  const t = useTranslation();
  const id = useId();
  const ids = {
    message: `${id}-message`,
    counter: `${id}-counter`,
    email: `${id}-email`,
    emailHelp: `${id}-email-help`,
    error: `${id}-error`,
    privacy: `${id}-privacy`,
  };
  const navigation = useNavigation();
  const pending =
    navigation.state !== 'idle' && navigation.formMethod?.toUpperCase() === 'POST';

  const [message, setMessage] = useState(result?.values.message ?? '');
  const [email, setEmail] = useState(result?.values.email ?? '');
  const [error, setError] = useState<FeedbackActionError | null>(
    result?.error ?? null,
  );
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  // Blocks a second submit before the navigation state catches up.
  const submitting = useRef(false);

  useEffect(() => {
    if (navigation.state === 'idle') submitting.current = false;
  }, [navigation.state]);

  // A new answer from the server: show it and move focus to what needs fixing.
  useEffect(() => {
    if (!result) return;
    setError(result.error);
    focusFor(result.error);
  }, [result]);

  function focusFor(code: FeedbackActionError) {
    const field = feedbackErrorField(code);
    const target =
      field === 'message'
        ? messageRef.current
        : field === 'email'
          ? emailRef.current
          : errorRef.current;
    target?.focus();
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (pending || submitting.current) {
      event.preventDefault();
      return;
    }
    const parsed = parseFeedback({message, email});
    if ('error' in parsed) {
      event.preventDefault();
      setError(parsed.error);
      focusFor(parsed.error);
      return;
    }
    submitting.current = true;
    setError(null);
  }

  const errorField = error ? feedbackErrorField(error) : null;
  const length = feedbackLength(message);
  const tooLong = length > MAX_FEEDBACK_LENGTH;

  return (
    <Form
      action="/feedback"
      aria-busy={pending}
      aria-labelledby={`${id}-title`}
      className="space-y-6"
      method="post"
      // The browser's own validation messages ignore the store language.
      noValidate
      onSubmit={onSubmit}
    >
      <h2 className="sr-only" id={`${id}-title`}>
        {t('feedback.formTitle')}
      </h2>

      <div>
        <label className="mb-1 block text-sm text-ink" htmlFor={ids.message}>
          {t('feedback.message')}
        </label>
        <textarea
          aria-describedby={
            errorField === 'message' ? `${ids.error} ${ids.counter}` : ids.counter
          }
          aria-invalid={errorField === 'message' || tooLong}
          // eslint-disable-next-line jsx-a11y/no-autofocus -- only after a rejected send, also without JavaScript
          autoFocus={errorField === 'message'}
          className={`${FIELD} py-2`}
          id={ids.message}
          name={FEEDBACK_FIELD.message}
          onChange={(event) => {
            setMessage(event.target.value);
            setError(null);
          }}
          ref={messageRef}
          required
          rows={7}
          value={message}
        />
        <p
          className={`mt-1 text-xs ${tooLong ? 'text-red-800' : 'text-primary'}`}
          id={ids.counter}
        >
          {t('feedback.counter', {count: length, max: MAX_FEEDBACK_LENGTH})}
        </p>
      </div>

      <div>
        <label className="mb-1 block text-sm text-ink" htmlFor={ids.email}>
          {t('feedback.email')}
        </label>
        <input
          aria-describedby={
            errorField === 'email' ? `${ids.error} ${ids.emailHelp}` : ids.emailHelp
          }
          aria-invalid={errorField === 'email'}
          autoComplete="email"
          // eslint-disable-next-line jsx-a11y/no-autofocus -- only after a rejected send, also without JavaScript
          autoFocus={errorField === 'email'}
          className={`${FIELD} min-h-[44px]`}
          id={ids.email}
          maxLength={MAX_EMAIL_LENGTH}
          name={FEEDBACK_FIELD.email}
          onChange={(event) => {
            setEmail(event.target.value);
            setError(null);
          }}
          ref={emailRef}
          type="email"
          value={email}
        />
        <p className="mt-1 text-xs text-primary" id={ids.emailHelp}>
          {t('feedback.emailHelp')}
        </p>
      </div>

      {/* Honeypot: off-screen and hidden from assistive technology; people never fill it in. */}
      <div aria-hidden="true" className="absolute -left-[10000px] top-auto size-px overflow-hidden">
        <label htmlFor={`${id}-hp`}>{t('feedback.honeypot')}</label>
        <input
          autoComplete="off"
          defaultValue=""
          id={`${id}-hp`}
          name={FEEDBACK_FIELD.honeypot}
          tabIndex={-1}
          type="text"
        />
      </div>

      <p
        className="text-sm text-red-800"
        id={ids.error}
        ref={errorRef}
        role="alert"
        tabIndex={-1}
      >
        {error
          ? t(`feedback.error.${error}`, {max: MAX_FEEDBACK_LENGTH})
          : null}
      </p>

      <p className="text-xs leading-6 text-primary" id={ids.privacy}>
        {t('feedback.privacy')}{' '}
        <Link className="underline underline-offset-2" to="/policies/privacy-policy">
          {t('policy.privacy')}
        </Link>
      </p>

      <button
        aria-describedby={ids.privacy}
        className="min-h-[44px] w-full bg-primary px-6 text-[11px] font-medium uppercase tracking-widest text-white hover:bg-bark disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        disabled={pending}
        type="submit"
      >
        {pending ? t('feedback.sending') : t('feedback.send')}
      </button>
    </Form>
  );
}
