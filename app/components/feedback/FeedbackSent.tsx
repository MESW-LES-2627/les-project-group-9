import {useEffect, useRef} from 'react';
import {Link} from 'react-router';
import {useTranslation} from '~/lib/i18n';

/**
 * Confirmation shown once after feedback was saved (US-063). It takes focus,
 * so screen readers announce it after the redirect: through the server-rendered
 * `autofocus` without JavaScript, and an effect with it (React only applies
 * `autoFocus` to form controls).
 */
export function FeedbackSent() {
  const t = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div
      // eslint-disable-next-line jsx-a11y/no-autofocus -- the page exists to show this result
      autoFocus
      ref={ref}
      className="border-y border-line py-12 text-center"
      role="status"
      tabIndex={-1}
    >
      <h2 className="font-display text-2xl text-ink">{t('feedback.sentTitle')}</h2>
      <p className="mt-3 text-sm leading-7 text-primary">{t('feedback.sentText')}</p>
      <Link
        className="mt-6 inline-flex min-h-[44px] items-center border border-line px-6 text-[11px] font-medium uppercase tracking-widest text-primary hover:border-bark"
        to="/feedback"
      >
        {t('feedback.sendMore')}
      </Link>
    </div>
  );
}
