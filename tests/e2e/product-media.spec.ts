import {expect, test} from '@playwright/test';

test('keeps the product page hidden until its primary image is ready', async ({
  page,
}) => {
  await page.goto('/');

  const productLink = page
    .getByRole('region', {name: 'Currently coveted'})
    .locator('a[href^="/products/"]')
    .first();

  const href = await productLink.getAttribute('href');
  expect(href).toBeTruthy();

  await page.route('https://cdn.shopify.com/**', async (route) => {
    if (route.request().resourceType() === 'image') {
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }

    await route.continue();
  });

  await productLink.click();

  const skeleton = page.getByRole('status', {name: 'Loading…'});
  await expect(skeleton).toBeVisible();
  await expect(page.getByRole('heading', {level: 1})).not.toBeVisible();

  await expect(skeleton).toBeHidden({timeout: 10_000});
  await expect(page.getByRole('heading', {level: 1})).toBeVisible();
  await expect(
    page.getByRole('button', {name: /^(Add to bag|Sold out)$/}),
  ).toBeVisible();
});
