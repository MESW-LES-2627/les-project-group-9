import {useId, type FormEvent, type RefObject} from 'react';
import type {useContactForm} from '~/components/chat/useContactForm';
import {useTranslation} from '~/lib/i18n';
import {
  MAX_EMAIL_LENGTH,
  MAX_SUPPORT_MESSAGE_LENGTH,
} from '~/lib/support/message';

const FIELD =
  'w-full border border-line bg-transparent px-3 text-sm text-primary outline-none focus:border-bark';

type ContactFormProps = {
  form: ReturnType<typeof useContactForm>;
  emailRef: RefObject<HTMLInputElement>;
};

/** Email and message form that reaches the store team from the chat (US-074). */
export function ContactForm({form, emailRef}: ContactFormProps) {
  const t = useTranslation();
  const id = useId();
  const {draft, pending, error} = form;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void form.send();
  }

  return (
    <form
      aria-busy={pending}
      aria-labelledby={`${id}-title`}
      className="space-y-3"
      // The browser's own validation messages ignore the store language.
      noValidate
      onSubmit={onSubmit}
    >
      <h3 className="font-display text-xl text-ink" id={`${id}-title`}>
        {t('support.title')}
      </h3>

      <div>
        <label className="mb-1 block text-sm text-ink" htmlFor={`${id}-email`}>
          {t('support.email')}
        </label>
        <input
          aria-describedby={`${id}-help ${id}-error`}
          aria-invalid={error === 'invalid_email'}
          autoComplete="email"
          className={`${FIELD} min-h-[44px]`}
          disabled={pending}
          id={`${id}-email`}
          maxLength={MAX_EMAIL_LENGTH}
          onChange={(event) => form.change({email: event.target.value})}
          ref={emailRef}
          required
          type="email"
          value={draft.email}
        />
        <p className="mt-1 text-xs text-primary" id={`${id}-help`}>
          {t('support.emailHelp')}
        </p>
      </div>

      <div>
        <label className="mb-1 block text-sm text-ink" htmlFor={`${id}-message`}>
          {t('support.message')}
        </label>
        <textarea
          aria-describedby={`${id}-error`}
          aria-invalid={error === 'empty_message' || error === 'message_too_long'}
          className={`${FIELD} py-2`}
          disabled={pending}
          id={`${id}-message`}
          maxLength={MAX_SUPPORT_MESSAGE_LENGTH}
          onChange={(event) => form.change({message: event.target.value})}
          required
          rows={4}
          value={draft.message}
        />
      </div>

      <p className="text-sm text-red-800" id={`${id}-error`} role="alert">
        {error
          ? t(`support.error.${error}`, {max: MAX_SUPPORT_MESSAGE_LENGTH})
          : null}
      </p>

      <div className="flex flex-wrap gap-3">
        <button
          className="min-h-[44px] bg-primary px-5 text-xs font-medium uppercase tracking-widest text-white hover:bg-bark disabled:cursor-not-allowed disabled:opacity-40"
          disabled={pending}
          type="submit"
        >
          {pending ? t('support.sending') : t('support.send')}
        </button>
        <button
          className="min-h-[44px] border border-line px-5 text-xs font-medium uppercase tracking-widest text-primary hover:border-bark"
          disabled={pending}
          onClick={form.cancel}
          type="button"
        >
          {t('support.cancel')}
        </button>
      </div>
    </form>
  );
}
