import {expect, test, type Page} from '@playwright/test';

test.beforeEach(async ({page}) => {
  await page.route('**/account/login*', (route) =>
    route.fulfill({contentType: 'text/html', body: '<h1>Login</h1>'}),
  );
});

/**
 * The login URL returns to the page the shopper came from. Only the path is
 * compared: product pages add the selected variant to the query after load.
 */
async function expectLoginPage(page: Page, returnPath: string) {
  await expect(page).toHaveURL((url) => {
    const returnTo = url.searchParams.get('return_to');
    return (
      url.pathname === '/account/login' &&
      returnTo !== null &&
      new URL(returnTo, url.origin).pathname === returnPath
    );
  });
}

test('a logged-out shopper is asked to log in on the favorites page', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', {name: /^Favorites/}).click();

  await expect(page).toHaveURL((url) => url.pathname === '/favorites');
  await expect(
    page.getByRole('heading', {name: 'Log in to save favorites.'}),
  ).toBeVisible();
  await expect(page.getByRole('link', {name: 'Log in'})).toHaveAttribute(
    'href',
    '/account/login?return_to=%2Ffavorites',
  );
});

test('the heart on a product page sends a logged-out shopper to log in', async ({
  page,
}) => {
  await page.goto('/collections/all');

  const href = await page
    .locator('a[href^="/products/"]')
    .first()
    .getAttribute('href');

  await page.goto(href!);

  const title = await page.getByRole('heading', {level: 1}).innerText();

  await page
    .getByRole('button', {name: `Log in to save ${title} to favorites`})
    .first()
    .click();

  await expectLoginPage(page, new URL(href!, page.url()).pathname);
});

test('the heart on a product card sends a logged-out shopper to log in', async ({
  page,
}) => {
  await page.goto('/collections/all');

  await page
    .getByRole('button', {name: /^Log in to save .+ to favorites$/})
    .first()
    .click();

  await expectLoginPage(page, '/collections/all');
});
