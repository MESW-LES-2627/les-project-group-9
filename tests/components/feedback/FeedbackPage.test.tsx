import {act, render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {createRoutesStub, data, redirect} from 'react-router';
import {describe, expect, it, vi} from 'vitest';
import FeedbackPage from '~/routes/feedback';
import {FEEDBACK_FIELD, MAX_FEEDBACK_LENGTH} from '~/lib/feedback/feedback';
import {
  createTranslator,
  LocaleContext,
  LOCALES,
  toAppLocale,
  type LocaleCode,
} from '~/lib/i18n';

const t = createTranslator('en');

type Reply = (form: FormData) => unknown | Promise<unknown>;

/**
 * The real page and form through a router stub. The action stands in for the
 * server: it records each post and answers like `routes/feedback.tsx`.
 */
function renderPage({reply, code = 'en'}: {reply?: Reply; code?: LocaleCode} = {}) {
  let sent = false;
  const posts: FormData[] = [];
  const Stub = createRoutesStub([
    {
      path: '/feedback',
      Component: FeedbackPage,
      loader: () => {
        const result = {sent};
        sent = false;
        return result;
      },
      action: async ({request}) => {
        const form = await request.formData();
        posts.push(form);
        const answer = reply ? await reply(form) : undefined;
        if (answer !== undefined) return answer;
        sent = true;
        return redirect('/feedback', 303);
      },
    },
  ]);
  render(
    <LocaleContext.Provider
      value={toAppLocale({language: LOCALES[code].language, country: 'US'})}
    >
      <Stub initialEntries={['/feedback']} />
    </LocaleContext.Provider>,
  );
  return {posts};
}

const messageField = () =>
  screen.findByRole('textbox', {name: t('feedback.message')});
const sendButton = () => screen.getByRole('button', {name: t('feedback.send')});

describe('Feedback page', () => {
  it('shows the form with its labels, counter, privacy note and no error', async () => {
    renderPage();

    expect(
      await screen.findByRole('heading', {level: 1, name: t('feedback.title')}),
    ).toBeInTheDocument();
    const message = await messageField();
    expect(message).toHaveAttribute('name', FEEDBACK_FIELD.message);
    expect(message).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('textbox', {name: t('feedback.email')})).toHaveAccessibleDescription(
      t('feedback.emailHelp'),
    );
    expect(
      screen.getByText(t('feedback.counter', {count: 0, max: MAX_FEEDBACK_LENGTH})),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', {name: t('policy.privacy')})).toHaveAttribute(
      'href',
      '/policies/privacy-policy',
    );
    expect(screen.getByRole('alert')).toBeEmptyDOMElement();
  });

  it('keeps the honeypot out of the accessibility tree and the tab order', async () => {
    renderPage();
    await messageField();
    const honeypot = document.querySelector<HTMLInputElement>(
      `[name="${FEEDBACK_FIELD.honeypot}"]`,
    );
    expect(honeypot).not.toBeNull();
    expect(honeypot).toHaveAttribute('tabindex', '-1');
    expect(honeypot).toHaveAttribute('autocomplete', 'off');
    expect(honeypot!.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.queryByRole('textbox', {name: t('feedback.honeypot')})).toBeNull();
  });

  it.each([
    ['empty', ''],
    ['whitespace-only', '   \n  '],
  ])('does not send an %s message: alert, focus, text kept (AC2)', async (_label, text) => {
    const user = userEvent.setup();
    const {posts} = renderPage();
    const message = await messageField();
    if (text) await user.type(message, text);
    await user.click(sendButton());

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(t('feedback.error.empty_message'));
    expect(message).toHaveFocus();
    expect(message).toHaveAttribute('aria-invalid', 'true');
    expect(message.getAttribute('aria-describedby')).toContain(alert.id);
    expect(message).toHaveValue(text);
    expect(posts).toHaveLength(0);
  });

  it('clears the message once the shopper types again', async () => {
    const user = userEvent.setup();
    renderPage();
    const message = await messageField();
    await user.click(sendButton());
    await user.type(message, 'Nice');
    expect(screen.getByRole('alert')).toBeEmptyDOMElement();
    expect(message).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('counts characters and flags text over the limit before sending', async () => {
    const user = userEvent.setup();
    const {posts} = renderPage();
    const message = await messageField();
    await user.click(message);
    await user.paste('x'.repeat(MAX_FEEDBACK_LENGTH + 1));
    expect(
      screen.getByText(
        t('feedback.counter', {count: MAX_FEEDBACK_LENGTH + 1, max: MAX_FEEDBACK_LENGTH}),
      ),
    ).toBeInTheDocument();
    expect(message).toHaveAttribute('aria-invalid', 'true');

    await user.click(sendButton());
    expect(screen.getByRole('alert')).toHaveTextContent(
      t('feedback.error.message_too_long', {max: MAX_FEEDBACK_LENGTH}),
    );
    expect(posts).toHaveLength(0);
  });

  it('checks an email when one is given and focuses it', async () => {
    const user = userEvent.setup();
    const {posts} = renderPage();
    await user.type(await messageField(), 'Great shop');
    const email = screen.getByRole('textbox', {name: t('feedback.email')});
    await user.type(email, 'ana@');
    await user.click(sendButton());

    expect(screen.getByRole('alert')).toHaveTextContent(t('feedback.error.invalid_email'));
    expect(email).toHaveFocus();
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(posts).toHaveLength(0);
  });

  it('sends once, shows the pending state, then a focused confirmation (AC1)', async () => {
    const user = userEvent.setup();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const {posts} = renderPage({
      reply: async () => {
        await gate;
        return undefined;
      },
    });
    await user.type(await messageField(), '  Lovely packaging  ');
    await user.type(screen.getByRole('textbox', {name: t('feedback.email')}), 'ana@example.com');
    await user.dblClick(sendButton());

    const pending = await screen.findByRole('button', {name: t('feedback.sending')});
    expect(pending).toBeDisabled();
    await user.click(pending);
    await act(async () => release());

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent(t('feedback.sentTitle'));
    await waitFor(() => expect(status).toHaveFocus());
    expect(posts).toHaveLength(1);
    expect(posts[0]!.get(FEEDBACK_FIELD.message)).toBe('  Lovely packaging  ');
    expect(posts[0]!.get(FEEDBACK_FIELD.email)).toBe('ana@example.com');
    expect(posts[0]!.get(FEEDBACK_FIELD.honeypot)).toBe('');

    await user.click(screen.getByRole('link', {name: t('feedback.sendMore')}));
    expect(await messageField()).toHaveValue('');
  });

  it.each([
    ['unavailable', 503],
    ['too_many_requests', 429],
  ] as const)(
    'keeps the text and re-enables the button when the server answers %s',
    async (error, status) => {
      const user = userEvent.setup();
      renderPage({
        reply: (form) =>
          data(
            {
              error,
              values: {
                message: String(form.get(FEEDBACK_FIELD.message)),
                email: String(form.get(FEEDBACK_FIELD.email)),
              },
            },
            {status},
          ),
      });
      const message = await messageField();
      await user.type(message, 'Please add more rings');
      await user.click(sendButton());

      const alert = await screen.findByText(t(`feedback.error.${error}`));
      expect(alert).toHaveAttribute('role', 'alert');
      await waitFor(() => expect(alert).toHaveFocus());
      expect(message).toHaveValue('Please add more rings');
      expect(sendButton()).toBeEnabled();
      expect(screen.queryByRole('status')).toBeNull();
    },
  );

  it('focuses the message when the server rejects it as empty', async () => {
    const user = userEvent.setup();
    const reply = vi.fn(() =>
      data({error: 'empty_message', values: {message: ' ', email: ''}}, {status: 400}),
    );
    renderPage({reply});
    const message = await messageField();
    // A browser without the client check (e.g. text the server normalises away).
    await user.type(message, '\u0007');
    await user.click(sendButton());

    expect(await screen.findByText(t('feedback.error.empty_message'))).toBeInTheDocument();
    await waitFor(() => expect(message).toHaveFocus());
    expect(message).toHaveAttribute('aria-invalid', 'true');
  });

  it.each(['pt', 'fr'] as const)('is translated in %s', async (code) => {
    const tr = createTranslator(code);
    const user = userEvent.setup();
    renderPage({code});

    expect(await screen.findByRole('heading', {level: 1, name: tr('feedback.title')})).toBeInTheDocument();
    expect(screen.getByRole('textbox', {name: tr('feedback.email')})).toBeInTheDocument();
    expect(screen.getByRole('link', {name: tr('policy.privacy')})).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: tr('feedback.send')}));
    expect(screen.getByRole('alert')).toHaveTextContent(tr('feedback.error.empty_message'));
  });
});
