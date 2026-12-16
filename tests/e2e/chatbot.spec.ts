import {expect, test, type Page} from '@playwright/test';
import {seriousViolations} from './support/a11y';
import {expectTouchTarget} from './support/layout';

const LABELS = {
  en: {
    open: 'Ask the assistant',
    title: 'Shopping assistant',
    intro: 'Ask me about a piece, material or colour and I will point you to it.',
    inputLabel: 'Ask about products',
    placeholder: 'Ask about a piece…',
    send: 'Send question',
    close: 'Close assistant',
    unknown:
      'I do not know the answer to that yet. Try asking about a piece, material or colour.',
    error: 'The assistant is unavailable right now. Please try again.',
    retry: 'Try again',
  },
  pt: {
    open: 'Perguntar ao assistente',
    title: 'Assistente de compras',
    intro:
      'Pergunte-me sobre uma peça, material ou cor e indico-lhe onde a encontrar.',
    inputLabel: 'Perguntar sobre produtos',
    placeholder: 'Pergunte sobre uma peça…',
    send: 'Enviar pergunta',
    close: 'Fechar assistente',
  },
  fr: {
    open: 'Demander à l’assistant',
    title: 'Assistant de boutique',
    intro:
      'Posez-moi une question sur une pièce, une matière ou une couleur et je vous indiquerai où la trouver.',
    inputLabel: 'Poser une question sur les produits',
    placeholder: 'Posez une question sur une pièce…',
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

test('asks about a product and opens the linked product page', async ({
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

  await link.click();
  await expect(page).toHaveURL(/\/products\/aura-bracelet(?:\?|$)/);
  await expect(chatDialog(page)).toHaveCount(0);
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
