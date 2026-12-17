import {expect, test, type Locator, type Page} from '@playwright/test';
import {seriousViolations} from './support/a11y';
import {postJson} from './support/api';
import {productLinks} from './support/catalog';
import {expectTouchTarget} from './support/layout';
import {
  purchaseButton,
  purchasePanel,
  waitForProductPage,
} from './support/product';
import {waitForScrollToSettle} from './support/scroll';

// US-072 to US-074. The "real catalog" and "real store" tests go through /api/chat to the active store
// (mock.shop in CI) and need no model key. The others stub /api/chat to reach
// states the store cannot produce on demand.

const LABELS = {
  en: {
    open: 'Ask the assistant',
    title: 'Shopping assistant',
    intro: 'Ask me about a piece, sizing, shipping, returns or your orders.',
    inputLabel: 'Your question',
    placeholder: 'Ask a question…',
    send: 'Send question',
    close: 'Close assistant',
    unknown:
      'I do not know the answer to that yet. Try asking in another way, or send your question to our team.',
    error: 'The assistant is unavailable right now. Please try again.',
    retry: 'Try again',
    refundSource: 'From our refund policy:',
    refundLink: 'Read the full refund policy',
    ordersLogin: 'Log in to see your orders and their status.',
    loginLink: 'Log in',
    handoff:
      'Of course. Send a message to our team and a person will reply by email.',
    contact: 'Talk to a person',
    email: 'Your email address',
    message: 'Your message',
    sendMessage: 'Send message',
    back: 'Back to the assistant',
    messageSent: /reply by email within \d+ business days?\./,
    messageFailed: 'Your message was not sent. Please try again in a moment.',
  },
  pt: {
    open: 'Perguntar ao assistente',
    title: 'Assistente de compras',
    intro:
      'Pergunte-me sobre uma peça, tamanhos, envios, devoluções ou as suas encomendas.',
    inputLabel: 'A sua pergunta',
    placeholder: 'Faça uma pergunta…',
    send: 'Enviar pergunta',
    close: 'Fechar assistente',
  },
  fr: {
    open: 'Demander à l’assistant',
    title: 'Assistant de boutique',
    intro:
      'Posez-moi une question sur une pièce, les tailles, la livraison, les retours ou vos commandes.',
    inputLabel: 'Votre question',
    placeholder: 'Posez une question…',
    send: 'Envoyer la question',
    close: 'Fermer l’assistant',
  },
} as const;

type Lang = keyof typeof LABELS;

const PRODUCT = {
  id: 'gid://shopify/Product/1',
  title: 'Aura bracelet',
  handle: 'aura-bracelet',
  image: {
    url: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==',
    altText: 'Aura bracelet',
    width: 64,
    height: 64,
  },
  price: {amount: '49.0', currencyCode: 'EUR'},
  availableForSale: true,
};

function chatDialog(page: Page, lang: Lang = 'en') {
  return page.getByRole('dialog', {name: LABELS[lang].title});
}

async function openChat(page: Page, lang: Lang = 'en') {
  await page.getByRole('button', {name: LABELS[lang].open}).click();
  const dialog = chatDialog(page, lang);
  await expect(dialog).toBeVisible();
  return dialog;
}

async function ask(dialog: Locator, question: string) {
  const input = dialog.getByRole('textbox', {name: LABELS.en.inputLabel});
  await input.fill(question);
  await input.press('Enter');
}

async function setLocale(page: Page, lang: Lang) {
  await page.context().addCookies([
    {
      name: 'jeweliette_locale',
      value: lang,
      url: 'http://localhost:3000',
    },
  ]);
}

test('opens from the launcher, focuses the input and closes with Escape or the close button', async ({
  page,
}) => {
  await page.goto('/');
  const launcher = page.getByRole('button', {name: LABELS.en.open});
  await expect(launcher).toBeVisible();
  await expect(launcher).toHaveAttribute('aria-expanded', 'false');
  await expectTouchTarget(launcher);

  await launcher.click();
  await expect(launcher).toHaveAttribute('aria-expanded', 'true');
  const dialog = chatDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(LABELS.en.intro)).toBeVisible();
  await expect(
    dialog.getByRole('textbox', {name: LABELS.en.inputLabel}),
  ).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(launcher).toBeFocused();

  await launcher.click();
  const reopened = chatDialog(page);
  await reopened.getByRole('button', {name: LABELS.en.close}).click();
  await expect(reopened).toBeHidden();
});

test.describe('real catalog', () => {
  test('answers about a product and opens its page', async ({page}) => {
    test.setTimeout(60_000);
    const [href] = await productLinks(page);
    await page.goto(href!);
    await waitForProductPage(page);
    const title = await page.getByRole('heading', {level: 1}).innerText();

    const dialog = await openChat(page);
    const input = dialog.getByRole('textbox', {name: LABELS.en.inputLabel});
    await input.fill(title);
    await input.press('Enter');

    // Longer than the server's 15s model timeout, for stores with a key set.
    const link = dialog.getByRole('link').first();
    await expect(link).toBeVisible({timeout: 20_000});
    const target = await link.getAttribute('href');
    expect(target).toMatch(/^\/products\/[^/]+$/);

    await link.click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL((url) => url.pathname === target);
    await waitForProductPage(page);
    await expect(purchasePanel(page)).toBeVisible();
  });

  test('says it does not know when the question names no product', async ({
    page,
  }) => {
    await page.goto('/');
    const dialog = await openChat(page);
    const input = dialog.getByRole('textbox', {name: LABELS.en.inputLabel});
    await input.fill('What is this?');
    await input.press('Enter');

    await expect(dialog.getByText(LABELS.en.unknown)).toBeVisible();
    await expect(dialog.getByRole('link')).toHaveCount(0);
  });
});

// US-073. Needs a refund policy in the active store (mock.shop has one).
test.describe('real store', () => {
  test('quotes the refund policy and opens it', async ({page}) => {
    await page.goto('/');
    const dialog = await openChat(page);
    await ask(dialog, 'Can I return a ring?');

    await expect(dialog.getByText(LABELS.en.refundSource)).toBeVisible();
    await expect(dialog.getByRole('blockquote')).not.toBeEmpty();
    // A long excerpt starts in view, not at its end.
    await expect(dialog.getByText('Can I return a ring?')).toBeInViewport();
    await dialog.getByRole('link', {name: LABELS.en.refundLink}).click();
    await expect(page).toHaveURL('/policies/refund-policy');
    await expect(chatDialog(page)).toHaveCount(0);
  });

  test('asks a guest to log in to see an order', async ({page}) => {
    await page.goto('/');
    const dialog = await openChat(page);
    await ask(dialog, 'Where is my order?');

    await expect(dialog.getByText(LABELS.en.ordersLogin)).toBeVisible();
    await expect(
      dialog.getByRole('link', {name: LABELS.en.loginLink}),
    ).toHaveAttribute('href', '/account/login?return_to=%2Faccount%2Forders');
  });
});

// US-074. /api/support-messages is stubbed for accepted messages, so that no
// test ever writes to the store.
test.describe('message to the team', () => {
  test('sends a message and confirms the expected reply time', async ({
    page,
  }) => {
    const statuses = [503, 201];
    const posted: unknown[] = [];
    await page.route('**/api/support-messages', async (route) => {
      posted.push(route.request().postDataJSON());
      const status = statuses.shift()!;
      await route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify(
          status === 201 ? {sent: true} : {error: 'unavailable'},
        ),
      });
    });
    await page.setViewportSize({width: 375, height: 667});
    await page.goto('/');
    const dialog = await openChat(page);
    await ask(dialog, 'I want to talk to a person');
    await expect(dialog.getByText(LABELS.en.handoff)).toBeVisible();

    const contact = dialog.getByRole('button', {name: LABELS.en.contact});
    await expectTouchTarget(contact);
    await contact.click();
    const email = dialog.getByRole('textbox', {name: LABELS.en.email});
    const message = dialog.getByRole('textbox', {name: LABELS.en.message});
    const send = dialog.getByRole('button', {name: LABELS.en.sendMessage});
    await expect(email).toBeFocused();
    await expectTouchTarget(email);
    await expectTouchTarget(send);
    await expectTouchTarget(dialog.getByRole('button', {name: LABELS.en.back}));
    expect(await seriousViolations(page, ['[role="dialog"]'])).toEqual([]);

    await email.fill('shopper@example.com');
    await message.fill('Can you engrave a ring?');
    await send.click();
    await expect(dialog.getByText(LABELS.en.messageFailed)).toBeVisible();
    await expect(message).toHaveValue('Can you engrave a ring?');

    await send.click();
    await expect(dialog.getByText(LABELS.en.messageSent)).toBeInViewport();
    await expect(
      dialog.getByRole('textbox', {name: LABELS.en.inputLabel}),
    ).toBeFocused();
    const body = {
      email: 'shopper@example.com',
      message: 'Can you engrave a ring?',
    };
    expect(posted).toEqual([body, body]);
  });

  test('the endpoint rejects invalid messages and other sites', async ({
    playwright,
    baseURL,
    request,
  }) => {
    const post = (data: unknown, origin: string) =>
      postJson(playwright, baseURL, '/api/support-messages', data, {
        Origin: origin,
      });

    const invalid = await post({email: 'nobody', message: 'Hi'}, baseURL!);
    expect(invalid.status).toBe(400);
    expect(invalid.json).toEqual({error: 'invalid_email'});

    const foreign = await post({}, 'https://evil.example');
    expect(foreign.status).toBe(403);

    const read = await request.get('/api/support-messages');
    expect(read.status()).toBe(405);
    expect(read.headers()['allow']).toBe('POST');
  });
});

test.describe('chat endpoint', () => {
  test('rejects an empty question', async ({playwright, baseURL}) => {
    const response = await postJson(playwright, baseURL, '/api/chat', {
      message: ' ',
    });
    expect(response.status).toBe(400);
    expect(response.json).toEqual({error: 'invalid-message'});
    expect(response.headers['cache-control']).toContain('no-store');
  });

  test('only accepts POST', async ({request}) => {
    const response = await request.get('/api/chat');
    expect(response.status()).toBe(405);
    expect(response.headers()['allow']).toBe('POST');
  });
});

test('keeps the launcher above the compact purchase bar on a phone', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({width: 375, height: 812});
  const [href] = await productLinks(page);
  await page.goto(href!);
  await waitForProductPage(page);

  // Through the button, as a shopper scrolls: the bar follows it leaving view.
  await purchaseButton(page).scrollIntoViewIfNeeded();
  await waitForScrollToSettle(page);
  await page.locator('#reviews').scrollIntoViewIfNeeded();
  const bar = page.locator('[data-compact-bar="shown"]');
  await expect(bar).toBeVisible();
  // The bar slides in from below: measure only once it has arrived.
  await expect
    .poll(async () => {
      const box = await bar.boundingBox();
      return box ? Math.round(box.y + box.height) : null;
    })
    .toBe(812);

  const launcher = page.getByRole('button', {name: LABELS.en.open});
  const button = await launcher.boundingBox();
  const barBox = await bar.boundingBox();
  expect(button!.y + button!.height).toBeLessThanOrEqual(barBox!.y);
});

test('renders the answer with a card that links to the product', async ({
  page,
}) => {
  let posted: unknown;
  await page.route('**/api/chat', async (route) => {
    posted = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kind: 'answer',
        text: 'The Aura bracelet is gold.',
        products: [PRODUCT],
      }),
    });
  });

  await page.goto('/');
  const dialog = await openChat(page);
  const input = dialog.getByRole('textbox', {name: LABELS.en.inputLabel});
  await input.fill('Is the Aura bracelet gold?');
  await input.press('Enter');

  await expect(dialog.getByText('Is the Aura bracelet gold?')).toBeVisible();
  await expect(dialog.getByText('The Aura bracelet is gold.')).toBeVisible();
  expect(posted).toEqual({message: 'Is the Aura bracelet gold?'});

  const link = dialog.getByRole('link', {name: /Aura bracelet/});
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', '/products/aura-bracelet');
  await expect(link.getByText('€49')).toBeVisible();
  await expect(link.getByRole('img', {name: 'Aura bracelet'})).toBeVisible();
});

test('shows the unknown reply when it cannot answer', async ({page}) => {
  await page.route('**/api/chat', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({kind: 'unknown'}),
    });
  });

  await page.goto('/');
  const dialog = await openChat(page);
  const input = dialog.getByRole('textbox', {name: LABELS.en.inputLabel});
  await input.fill('What is the meaning of life?');
  await dialog.getByRole('button', {name: LABELS.en.send}).click();

  await expect(dialog.getByText(LABELS.en.unknown)).toBeVisible();
  await expect(dialog.getByRole('link')).toHaveCount(0);
});

test('keeps the question when the request fails and lets the shopper retry', async ({
  page,
}) => {
  let requests = 0;
  await page.route('**/api/chat', async (route) => {
    requests += 1;
    if (requests === 1) {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({error: 'unavailable'}),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kind: 'answer',
        text: 'The Aura bracelet is gold.',
        products: [PRODUCT],
      }),
    });
  });

  await page.goto('/');
  const dialog = await openChat(page);
  const input = dialog.getByRole('textbox', {name: LABELS.en.inputLabel});
  await input.fill('Is the Aura bracelet gold?');
  await input.press('Enter');

  const alert = dialog.getByRole('alert');
  await expect(alert).toContainText(LABELS.en.error);
  await expect(input).toHaveValue('Is the Aura bracelet gold?');

  await dialog.getByRole('button', {name: LABELS.en.retry}).click();
  await expect(dialog.getByText('The Aura bracelet is gold.')).toBeVisible();
  await expect(alert).toHaveCount(0);
  expect(requests).toBe(2);
});

test('works at phone width with touch-sized controls and no horizontal overflow', async ({
  page,
}) => {
  await page.setViewportSize({width: 375, height: 812});
  await page.route('**/api/chat', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({kind: 'answer', text: null, products: [PRODUCT]}),
    });
  });

  await page.goto('/');
  const launcher = page.getByRole('button', {name: LABELS.en.open});
  await expectTouchTarget(launcher);
  const dialog = await openChat(page);

  await expectTouchTarget(dialog.getByRole('button', {name: LABELS.en.send}));
  await expectTouchTarget(dialog.getByRole('button', {name: LABELS.en.close}));

  const input = dialog.getByRole('textbox', {name: LABELS.en.inputLabel});
  await input.fill('Aura bracelet');
  await input.press('Enter');
  await expect(dialog.getByRole('link', {name: /Aura bracelet/})).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test.describe('languages', () => {
  test.describe.configure({mode: 'parallel'});

  for (const lang of ['pt', 'fr'] as const) {
    test(`${lang}: launcher and dialog use the active language`, async ({
      page,
    }) => {
      await setLocale(page, lang);
      await page.goto('/');

      const launcher = page.getByRole('button', {name: LABELS[lang].open});
      await launcher.click();
      const dialog = chatDialog(page, lang);
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText(LABELS[lang].intro)).toBeVisible();
      await expect(
        dialog.getByRole('textbox', {name: LABELS[lang].inputLabel}),
      ).toHaveAttribute('placeholder', LABELS[lang].placeholder);
      await expect(
        dialog.getByRole('button', {name: LABELS[lang].send}),
      ).toBeVisible();
      await expect(
        dialog.getByRole('button', {name: LABELS[lang].close}),
      ).toBeVisible();
    });
  }
});

test('has no serious axe violations', async ({page}) => {
  await page.route('**/api/chat', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kind: 'answer',
        text: 'The Aura bracelet is gold.',
        products: [PRODUCT],
      }),
    });
  });

  await page.goto('/');
  const dialog = await openChat(page);
  const input = dialog.getByRole('textbox', {name: LABELS.en.inputLabel});
  await input.fill('Is the Aura bracelet gold?');
  await input.press('Enter');
  await expect(dialog.getByText('The Aura bracelet is gold.')).toBeVisible();

  expect(
    await seriousViolations(page, [
      '[role="dialog"]',
      'button[aria-haspopup="dialog"]',
    ]),
  ).toEqual([]);
});
