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
});
