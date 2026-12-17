import {render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {createRoutesStub} from 'react-router';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {ChatWidget} from '~/components/chat/ChatWidget';
import {
  createTranslator,
  LocaleContext,
  toAppLocale,
  type LocaleCode,
} from '~/lib/i18n';
import type {ChatProduct, ChatReply} from '~/lib/chat/types';
import {SUPPORT_REPLY_BUSINESS_DAYS} from '~/lib/support/message';

vi.mock('@shopify/hydrogen', () => ({
  Image: ({
    alt,
    className,
    data,
  }: {
    alt?: string;
    className?: string;
    data?: {url?: string} | null;
  }) =>
    data?.url ? <img alt={alt ?? ''} className={className} src={data.url} /> : null,
}));

const LANGUAGE = {en: 'EN', pt: 'PT_PT', fr: 'FR'} as const;

const PRODUCT: ChatProduct = {
  id: 'gid://shopify/Product/1',
  title: 'Aura bracelet',
  handle: 'aura-bracelet',
  image: {url: 'https://cdn.example/aura.jpg', altText: 'Aura bracelet'},
  price: {amount: '49.0', currencyCode: 'EUR'},
  availableForSale: true,
};

function jsonResponse(body: unknown, ok = true, status = 200) {
  return {ok, status, json: async () => body} as Response;
}

function renderWidget(code: LocaleCode = 'en') {
  const locale = toAppLocale({language: LANGUAGE[code], country: 'US'});
  const Stub = createRoutesStub([
    {
      path: '/',
      Component: () => (
        <LocaleContext.Provider value={locale}>
          <ChatWidget />
        </LocaleContext.Provider>
      ),
    },
    {
      path: '/policies/:handle',
      Component: () => <p>Policy page</p>,
    },
    {
      path: '/products/:handle',
      Component: () => <p>Product page</p>,
    },
  ]);
  const {unmount} = render(<Stub initialEntries={['/']} />);
  return {t: createTranslator(code), unmount};
}

/** A fetch stub whose response arrives only when the test calls `resolve`. */
function deferredFetch() {
  let resolve!: (response: Response) => void;
  const fetchMock = vi.fn<typeof fetch>(
    () =>
      new Promise<Response>((done) => {
        resolve = done;
      }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return {fetchMock, resolve: (response: Response) => resolve(response)};
}

/** jsdom has no layout: gives every element a content height to scroll to. */
function stubScrollHeight(height: number) {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(height);
}

async function openWidget(user: ReturnType<typeof userEvent.setup>, t: ReturnType<typeof createTranslator>) {
  const launcher = screen.getByRole('button', {name: t('chat.open')});
  await user.click(launcher);
  const dialog = await screen.findByRole('dialog', {name: t('chat.title')});
  return {launcher, dialog};
}

async function submitQuestion(
  user: ReturnType<typeof userEvent.setup>,
  t: ReturnType<typeof createTranslator>,
  question: string,
) {
  const input = screen.getByRole('textbox', {name: t('chat.inputLabel')});
  await user.type(input, question);
  await user.click(screen.getByRole('button', {name: t('chat.send')}));
}

describe('ChatWidget', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('opens from the launcher, focuses the input and closes with Escape or the close button', async () => {
    const user = userEvent.setup();
    const {t} = renderWidget();
    const launcher = screen.getByRole('button', {name: t('chat.open')});

    expect(launcher).toHaveAttribute('aria-haspopup', 'dialog');
    expect(launcher).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(launcher);
    const dialog = await screen.findByRole('dialog', {name: t('chat.title')});

    expect(launcher).toHaveAttribute('aria-expanded', 'true');
    expect(within(dialog).getByText(t('chat.intro'))).toBeInTheDocument();
    expect(screen.getByRole('textbox', {name: t('chat.inputLabel')})).toHaveFocus();
    expect(screen.getByRole('button', {name: t('chat.send')})).toBeDisabled();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(launcher).toHaveFocus();

    await user.click(launcher);
    const reopened = await screen.findByRole('dialog', {name: t('chat.title')});
    await user.click(within(reopened).getByRole('button', {name: t('chat.close')}));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks a question, posts it to /api/chat and renders the answer with a product link', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        kind: 'answer',
        text: 'The Aura bracelet is gold.',
        products: [PRODUCT],
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const {t} = renderWidget();

    await openWidget(user, t);
    await submitQuestion(user, t, 'Is the Aura bracelet gold?');

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/chat',
      expect.objectContaining({
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({message: 'Is the Aura bracelet gold?'}),
      }),
    );

    expect(await screen.findByText('The Aura bracelet is gold.')).toBeInTheDocument();
    expect(screen.getByText('Is the Aura bracelet gold?')).toBeInTheDocument();
    const link = screen.getByRole('link', {name: /Aura bracelet/});
    expect(link).toHaveAttribute('href', '/products/aura-bracelet');
    expect(screen.getByText('€49')).toBeInTheDocument();
    expect(screen.getByRole('img', {name: 'Aura bracelet'})).toHaveAttribute(
      'src',
      'https://cdn.example/aura.jpg',
    );
    expect(screen.getByRole('textbox', {name: t('chat.inputLabel')})).toHaveValue('');
  });

  it('closes and navigates when a result link is chosen', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({kind: 'answer', text: null, products: [PRODUCT]})),
    );
    const {t} = renderWidget();

    await openWidget(user, t);
    await submitQuestion(user, t, 'Aura bracelet');
    const link = await screen.findByRole('link', {name: /Aura bracelet/});
    await user.click(link);

    expect(await screen.findByText('Product page')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the localized discovery line for deterministic results and sold-out state', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          kind: 'answer',
          text: null,
          products: [{...PRODUCT, availableForSale: false}],
        }),
      ),
    );
    const {t} = renderWidget();

    await openWidget(user, t);
    await submitQuestion(user, t, 'Aura bracelet');

    expect(await screen.findByText(t('chat.results'))).toBeInTheDocument();
    expect(screen.getByText(t('product.soldOut'))).toBeInTheDocument();
    expect(screen.getByRole('link', {name: /Aura bracelet/})).toBeInTheDocument();
  });

  it('shows the unknown reply without a product link', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({kind: 'unknown'})));
    const {t} = renderWidget();

    await openWidget(user, t);
    await submitQuestion(user, t, 'Do you know the answer?');

    expect(await screen.findByText(t('chat.unknown'))).toBeInTheDocument();
    expect(screen.queryByRole('link', {name: /Aura bracelet/})).not.toBeInTheDocument();
  });

  it('shows a pending state while the request is in flight', async () => {
    const user = userEvent.setup();
    const {resolve} = deferredFetch();
    const {t} = renderWidget();

    await openWidget(user, t);
    await submitQuestion(user, t, 'Aura bracelet');

    expect(await screen.findByRole('status')).toHaveTextContent(t('chat.thinking'));
    expect(screen.getByRole('button', {name: t('chat.send')})).toBeDisabled();
    expect(screen.getByText('Aura bracelet')).toBeInTheDocument();

    resolve(jsonResponse({kind: 'unknown'}));
    expect(await screen.findByText(t('chat.unknown'))).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('button', {name: t('chat.send')})).toBeDisabled();
  });

  it('keeps the question on failure and retries from the error message', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({error: 'unavailable'}, false, 503))
      .mockResolvedValueOnce(jsonResponse({kind: 'unknown'}));
    vi.stubGlobal('fetch', fetchMock);
    const {t} = renderWidget();

    await openWidget(user, t);
    await submitQuestion(user, t, 'Aura bracelet');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(t('chat.error'));
    expect(screen.getByRole('textbox', {name: t('chat.inputLabel')})).toHaveValue(
      'Aura bracelet',
    );

    await user.click(screen.getByRole('button', {name: t('chat.retry')}));
    expect(await screen.findByText(t('chat.unknown'))).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the question once after a retry', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({error: 'unavailable'}, false, 503))
        .mockResolvedValueOnce(jsonResponse({kind: 'unknown'})),
    );
    const {t} = renderWidget();

    await openWidget(user, t);
    await submitQuestion(user, t, 'Aura bracelet');
    await user.click(await screen.findByRole('button', {name: t('chat.retry')}));
    await screen.findByText(t('chat.unknown'));

    expect(screen.getAllByText('Aura bracelet')).toHaveLength(1);
  });

  it('adds an edited question to the thread after a failure', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({error: 'unavailable'}, false, 503))
        .mockResolvedValueOnce(jsonResponse({kind: 'unknown'})),
    );
    const {t} = renderWidget();

    await openWidget(user, t);
    await submitQuestion(user, t, 'Aura');
    await screen.findByRole('alert');
    await submitQuestion(user, t, ' bracelet');
    await screen.findByText(t('chat.unknown'));

    expect(screen.getByText('Aura')).toBeInTheDocument();
    expect(screen.getByText('Aura bracelet')).toBeInTheDocument();
  });

  it('ignores a second question while the first is in flight', async () => {
    const user = userEvent.setup();
    const {fetchMock} = deferredFetch();
    const {t} = renderWidget();

    await openWidget(user, t);
    await submitQuestion(user, t, 'Aura bracelet');
    await user.type(
      screen.getByRole('textbox', {name: t('chat.inputLabel')}),
      'Moonlight ring{Enter}',
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows an answer that arrived while the dialog was closed', async () => {
    const user = userEvent.setup();
    const {resolve} = deferredFetch();
    const {t} = renderWidget();

    const {launcher} = await openWidget(user, t);
    await submitQuestion(user, t, 'Aura bracelet');
    await user.keyboard('{Escape}');
    resolve(jsonResponse({kind: 'unknown'}));
    await user.click(launcher);

    expect(await screen.findByText(t('chat.unknown'))).toBeInTheDocument();
    expect(screen.getByText('Aura bracelet')).toBeInTheDocument();
  });

  it('cancels the request when the widget unmounts', async () => {
    const user = userEvent.setup();
    const {fetchMock} = deferredFetch();
    const {t, unmount} = renderWidget();

    await openWidget(user, t);
    await submitQuestion(user, t, 'Aura bracelet');
    const signal = fetchMock.mock.calls[0]![1]?.signal;
    expect(signal?.aborted).toBe(false);

    unmount();
    expect(signal?.aborted).toBe(true);
  });

  it('scrolls to the newest message', async () => {
    const user = userEvent.setup();
    stubScrollHeight(900);
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({kind: 'unknown'})));
    const {t} = renderWidget();

    await openWidget(user, t);
    await submitQuestion(user, t, 'Aura bracelet');
    await screen.findByText(t('chat.unknown'));

    expect(screen.getByRole('log').scrollTop).toBe(900);
  });

  it('shows the newest message when the dialog is reopened', async () => {
    const user = userEvent.setup();
    stubScrollHeight(900);
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({kind: 'unknown'})));
    const {t} = renderWidget();

    const {launcher} = await openWidget(user, t);
    await submitQuestion(user, t, 'Aura bracelet');
    await screen.findByText(t('chat.unknown'));
    await user.keyboard('{Escape}');
    await user.click(launcher);

    expect(screen.getByRole('log').scrollTop).toBe(900);
  });

  it.each([
    ['answer text', {kind: 'answer', text: 1, products: []}],
    ['reply kind', {kind: 'other'}],
    ['reply', null],
    ['product', {kind: 'answer', text: null, products: [{title: 'Aura'}]}],
    ['product price', {kind: 'answer', text: null, products: [{...PRODUCT, price: null}]}],
  ])('treats an unexpected %s as an error', async (_label, body) => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(body)));
    const {t} = renderWidget();

    await openWidget(user, t);
    await submitQuestion(user, t, 'Aura bracelet');

    expect(await screen.findByRole('alert')).toHaveTextContent(t('chat.error'));
    expect(screen.getByRole('textbox', {name: t('chat.inputLabel')})).toHaveValue(
      'Aura bracelet',
    );
  });

  it('bounds the input length to the server limit', async () => {
    const user = userEvent.setup();
    const {t} = renderWidget();
    await openWidget(user, t);
    expect(screen.getByRole('textbox', {name: t('chat.inputLabel')})).toHaveAttribute(
      'maxlength',
      '300',
    );
  });

  it.each(['en', 'pt', 'fr'] as const)(
    '%s: uses translated labels and keeps the conversation inside the dialog',
    async (code) => {
      const user = userEvent.setup();
      vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({kind: 'unknown'})));
      const {t} = renderWidget(code);

      const {dialog} = await openWidget(user, t);
      expect(within(dialog).getByText(t('chat.intro'))).toBeInTheDocument();
      expect(screen.getByRole('textbox', {name: t('chat.inputLabel')})).toHaveAttribute(
        'placeholder',
        t('chat.placeholder'),
      );
      expect(within(dialog).getByRole('button', {name: t('chat.send')})).toBeInTheDocument();
      expect(within(dialog).getByRole('button', {name: t('chat.close')})).toBeInTheDocument();

      await submitQuestion(user, t, 'Aura bracelet');
      await waitFor(() =>
        expect(within(dialog).getByText(t('chat.unknown'))).toBeInTheDocument(),
      );
    },
  );

  it('quotes a store policy and links to all of it', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          kind: 'store-info',
          topic: 'returns',
          heading: 'Returns',
          paragraphs: ['You have 14 days.', '<b>Unworn</b> items only.'],
          path: '/policies/refund-policy',
        }),
      ),
    );
    const {t} = renderWidget();

    await openWidget(user, t);
    await submitQuestion(user, t, 'Can I return a ring?');

    expect(await screen.findByText(t('chat.source.returns'))).toBeInTheDocument();
    expect(screen.getByText('You have 14 days.')).toBeInTheDocument();
    // Text, never markup.
    expect(screen.getByText('<b>Unworn</b> items only.')).toBeInTheDocument();

    await user.click(screen.getByRole('link', {name: t('chat.sourceLink.returns')}));
    expect(await screen.findByText('Policy page')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks a guest to log in to see their orders and links a customer to them', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({kind: 'orders', loggedIn: false}))
        .mockResolvedValueOnce(jsonResponse({kind: 'orders', loggedIn: true})),
    );
    const {t} = renderWidget();

    await openWidget(user, t);
    await submitQuestion(user, t, 'Where is my order?');
    expect(await screen.findByText(t('chat.ordersLogin'))).toBeInTheDocument();
    expect(screen.getByRole('link', {name: t('chat.loginLink')})).toHaveAttribute(
      'href',
      '/account/login?return_to=%2Faccount%2Forders',
    );

    await submitQuestion(user, t, 'And now?');
    expect(await screen.findByText(t('chat.ordersReady'))).toBeInTheDocument();
    expect(screen.getByRole('link', {name: t('chat.ordersLink')})).toHaveAttribute(
      'href',
      '/account/orders',
    );
  });

  describe('message to the team', () => {
    /** Asks a question the assistant cannot answer and opens the form. */
    async function openForm(
      user: ReturnType<typeof userEvent.setup>,
      supportResponses: Array<Response | Promise<Response>>,
      code: LocaleCode = 'en',
    ) {
      const fetchMock = vi.fn<typeof fetch>(async (url) =>
        url === '/api/chat'
          ? jsonResponse({kind: 'unknown'})
          : supportResponses.shift()!,
      );
      vi.stubGlobal('fetch', fetchMock);
      const {t} = renderWidget(code);
      const {launcher} = await openWidget(user, t);
      await submitQuestion(user, t, 'Do you repair clasps?');
      await user.click(await screen.findByRole('button', {name: t('support.open')}));
      return {
        t,
        launcher,
        email: screen.getByRole('textbox', {name: t('support.email')}),
        message: screen.getByRole('textbox', {name: t('support.message')}),
        send: () => user.click(screen.getByRole('button', {name: t('support.send')})),
        sent: () =>
          fetchMock.mock.calls.filter(([url]) => url === '/api/support-messages'),
      };
    }

    const confirmation = (t: ReturnType<typeof createTranslator>) =>
      t('support.sent', {count: SUPPORT_REPLY_BUSINESS_DAYS});

    it.each(['en', 'pt', 'fr'] as const)(
      '%s: sends the unanswered question and confirms with the reply time',
      async (code) => {
        const user = userEvent.setup();
        const form = await openForm(user, [jsonResponse({sent: true}, true, 201)], code);

        expect(form.email).toHaveFocus();
        expect(form.message).toHaveValue('Do you repair clasps?');
        await user.type(form.email, 'ana@example.com');
        await form.send();

        const confirmed = await screen.findByText(confirmation(form.t));
        expect(confirmed).toHaveTextContent(String(SUPPORT_REPLY_BUSINESS_DAYS));
        expect(screen.getByRole('log')).toContainElement(confirmed);
        expect(JSON.parse(String(form.sent()[0]![1]?.body))).toEqual({
          email: 'ana@example.com',
          message: 'Do you repair clasps?',
        });
        expect(
          screen.getByRole('textbox', {name: form.t('chat.inputLabel')}),
        ).toHaveFocus();
      },
    );

    it('opens with an empty message when the shopper just asks for a person', async () => {
      const user = userEvent.setup();
      vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({kind: 'handoff'})));
      const {t} = renderWidget();
      await openWidget(user, t);
      await submitQuestion(user, t, 'Talk to a person please');

      expect(await screen.findByText(t('chat.handoff'))).toBeInTheDocument();
      await user.click(screen.getByRole('button', {name: t('support.open')}));
      expect(screen.getByRole('textbox', {name: t('support.message')})).toHaveValue('');
    });

    it('explains mistakes without sending', async () => {
      const user = userEvent.setup();
      const form = await openForm(user, []);

      await user.type(form.email, 'ana');
      await form.send();
      expect(screen.getByText(form.t('support.error.invalid_email'))).toBeInTheDocument();
      expect(form.email).toHaveAttribute('aria-invalid', 'true');

      await user.type(form.email, '@example.com');
      await user.clear(form.message);
      await form.send();
      expect(screen.getByText(form.t('support.error.empty_message'))).toBeInTheDocument();
      expect(form.sent()).toHaveLength(0);
    });

    it('keeps the message after a failure and can send it again', async () => {
      const user = userEvent.setup();
      const form = await openForm(user, [
        jsonResponse({error: 'unavailable'}, false, 503),
        jsonResponse({sent: true}, true, 201),
      ]);
      await user.type(form.email, 'ana@example.com');
      await form.send();

      expect(await screen.findByText(form.t('support.error.failed'))).toBeInTheDocument();
      expect(screen.queryByText(confirmation(form.t))).not.toBeInTheDocument();
      expect(form.message).toHaveValue('Do you repair clasps?');

      await form.send();
      expect(await screen.findByText(confirmation(form.t))).toBeInTheDocument();
    });

    it('confirms a message that was still being sent when the chat closed', async () => {
      const user = userEvent.setup();
      let resolve!: (response: Response) => void;
      const form = await openForm(user, [
        new Promise<Response>((done) => {
          resolve = done;
        }),
      ]);
      await user.type(form.email, 'ana@example.com');
      await form.send();
      expect(screen.getByRole('button', {name: form.t('support.sending')})).toBeDisabled();

      await user.keyboard('{Escape}');
      resolve(jsonResponse({sent: true}, true, 201));
      await user.click(form.launcher);
      expect(await screen.findByText(confirmation(form.t))).toBeInTheDocument();
    });

    it('keeps the draft when the shopper goes back to the assistant', async () => {
      const user = userEvent.setup();
      const form = await openForm(user, []);
      await user.type(form.message, ' It is urgent.');
      await user.click(screen.getByRole('button', {name: form.t('support.cancel')}));
      expect(
        screen.getByRole('textbox', {name: form.t('chat.inputLabel')}),
      ).toHaveFocus();

      await user.click(screen.getByRole('button', {name: form.t('support.open')}));
      expect(
        screen.getByRole('textbox', {name: form.t('support.message')}),
      ).toHaveValue('Do you repair clasps? It is urgent.');
    });
  });
});
