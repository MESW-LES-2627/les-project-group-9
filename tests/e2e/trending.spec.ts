import {expect, test, type Page} from '@playwright/test';
import {expectTouchTarget} from './support/layout';

/*
 * US-076. The Trending selection is the store's `trending` collection, so the
 * active store decides what the page shows: products (local store) or the
 * "not available" state (mock.shop in CI has no such collection). Each test
 * accepts either, but never another catalogue. No product names or prices.
 */

const TEXT = {
  en: {
    heading: 'Trending',
    eyebrow: 'Highlighted now',
    states: /^(Trending is not available yet\.|No trending pieces right now\.)$/,
    missing: 'Trending is not available yet.',
  },
  pt: {
    heading: 'Tendências',
    eyebrow: 'Seleção do momento',
    states:
      /^(As tendências ainda não estão disponíveis\.|De momento não há peças em tendência\.)$/,
  },
  fr: {
    heading: 'Tendances',
    eyebrow: 'La sélection du moment',
    states:
      /^(Les tendances ne sont pas encore disponibles\.|Aucune pièce tendance pour le moment\.)$/,
  },
} as const;

type Lang = keyof typeof TEXT;

async function setLanguage(page: Page, lang: Lang) {
  await page.context().addCookies([
    {name: 'jeweliette_locale', value: lang, url: 'http://localhost:3000'},
  ]);
}

/** Unique product paths of the cards on the page, in order. */
async function productPaths(page: Page) {
  return page
    .locator('main article a[href^="/products/"]')
    .evaluateAll((links) => [
      ...new Set(
        links.map((link) => (link.getAttribute('href') ?? '').split('?')[0]),
      ),
    ]);
}

/** The store menu may link to the page or to the collection (which redirects). */
const TRENDING_HREF = /^\/(trending|collections\/trending)(\?|$)/;
const MENU_HREF_HINT =
  'The store main-menu Trending item must link to /trending or the Trending collection';

async function hasSelection(page: Page) {
  return (await page.locator('main article').count()) > 0;
}

/** The main navigation's Trending link, or `null` when the store menu has none. */
async function trendingNavLink(page: Page, scope: 'banner' | 'dialog') {
  const container =
    scope === 'dialog'
      ? page.getByRole('dialog', {name: 'Menu'})
      : page.getByRole('banner');
  // Phone menu items carry a number before the title ("02Trending").
  const link = container.getByRole('link', {name: /^(\d+)?Trending$/});
  return (await link.count()) > 0 ? link.first() : null;
}

test('Trending in the main navigation opens the dedicated page', async ({
  page,
}) => {
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto('/');

  const link = await trendingNavLink(page, 'banner');
  if (!link) {
    test.skip(true, 'The store main-menu has no Trending item (e.g. mock.shop).');
    return;
  }

  await expect(link, MENU_HREF_HINT).toHaveAttribute('href', TRENDING_HREF);
  await link.click();

  await expect(page).toHaveURL((url) => url.pathname === '/trending');
  await expect(page.getByRole('heading', {level: 1})).toBeVisible();
  await expect(page.getByText(TEXT.en.eyebrow)).toBeVisible();
});

test('Trending is reachable from the phone menu', async ({page}) => {
  await page.setViewportSize({width: 375, height: 800});
  await page.goto('/');

  await page.getByRole('banner').getByRole('button', {name: 'Open menu'}).click();
  await expect(page.getByRole('dialog', {name: 'Menu'})).toBeVisible();
  const link = await trendingNavLink(page, 'dialog');
  if (!link) {
    test.skip(true, 'The store main-menu has no Trending item (e.g. mock.shop).');
    return;
  }

  await expect(link, MENU_HREF_HINT).toHaveAttribute('href', TRENDING_HREF);
  await expectTouchTarget(link);
  await link.click();

  await expect(page).toHaveURL((url) => url.pathname === '/trending');
  await expect(page.getByText(TEXT.en.eyebrow)).toBeVisible();
});

test('the Trending page shows the selection or a clear state, never another catalogue', async ({
  page,
}) => {
  const response = await page.goto('/trending');

  await expect(page.getByText(TEXT.en.eyebrow)).toBeVisible();
  await expect(page.getByRole('heading', {level: 1})).toBeVisible();

  if (await hasSelection(page)) {
    expect(response?.status()).toBe(200);
    const paths = await productPaths(page);
    expect(paths.length).toBeGreaterThan(0);

    await page.locator(`main a[href^="${paths[0]}"]`).first().click();
    await expect(page).toHaveURL((url) => url.pathname === paths[0]);
    await expect(
      page.getByRole('button', {name: /^(Add to bag|Sold out)$/}),
    ).toBeVisible();
  } else {
    await expect(
      page.getByRole('heading', {level: 2, name: TEXT.en.states}),
    ).toBeVisible();
    // A missing collection answers 404; an empty selection is still a page.
    const missing = page.getByRole('heading', {level: 2, name: TEXT.en.missing});
    expect(response?.status()).toBe((await missing.count()) > 0 ? 404 : 200);
    await expect(page.locator('main a[href^="/products/"]')).toHaveCount(0);
    await expect(
      page.getByRole('link', {name: 'Browse collections'}),
    ).toHaveAttribute('href', '/collections');
  }
});

test('product links on the Trending page work with the keyboard', async ({
  page,
}) => {
  await page.goto('/trending');
  test.skip(!(await hasSelection(page)), 'The store has no Trending selection.');

  const [path] = await productPaths(page);
  const link = page.locator(`main article a[href="${path}"]`).first();

  // Skip the header with the skip link, as a keyboard user would, then Tab
  // through the toolbar until the first product link has focus.
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', {name: 'Skip to content'})).toBeFocused();
  await page.keyboard.press('Enter');
  for (let presses = 0; presses < 60; presses += 1) {
    if (await link.evaluate((node) => node === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await expect(link).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL((url) => url.pathname === path);
});

test('Load more continues the selection without duplicates', async ({page}) => {
  await page.goto('/trending');

  const loadMore = page.getByRole('link', {name: 'Load more'});
  test.skip(
    (await loadMore.count()) === 0,
    'The Trending selection fits on one page (12 products or fewer).',
  );

  const first = await productPaths(page);
  await loadMore.click();
  await expect
    .poll(async () => (await productPaths(page)).length)
    .toBeGreaterThan(first.length);

  const cards = await page.locator('main article').count();
  const all = await productPaths(page);
  expect(all.slice(0, first.length)).toEqual(first);
  expect(all.length).toBe(cards);
});

test('/collections/trending opens the dedicated Trending page', async ({page}) => {
  await page.goto('/collections/trending?sort=newest');

  await expect(page).toHaveURL(
    (url) => url.pathname === '/trending' && url.searchParams.get('sort') === 'newest',
  );
  await expect(page.getByText(TEXT.en.eyebrow)).toBeVisible();
});

for (const lang of ['pt', 'fr'] as const) {
  test(`the Trending page interface is in ${lang.toUpperCase()}`, async ({page}) => {
    await setLanguage(page, lang);
    await page.goto('/trending');

    await expect(page.locator('html')).toHaveAttribute('lang', new RegExp(`^${lang}`));
    await expect(page.getByText(TEXT[lang].eyebrow)).toBeVisible();

    if (!(await hasSelection(page))) {
      await expect(
        page.getByRole('heading', {level: 1, name: TEXT[lang].heading}),
      ).toBeVisible();
      await expect(
        page.getByRole('heading', {level: 2, name: TEXT[lang].states}),
      ).toBeVisible();
    }
  });
}
