import {expect, test} from '@playwright/test';
import {purchaseButton} from './support/product';

test('keeps the product page hidden until its primary image is ready', async ({
  page,
}) => {
  await page.goto('/');

  const productLink = page
    .getByRole('region', {name: 'Currently coveted'})
    .locator('a[href^="/products/"]')
    .first();

  const href = await productLink.getAttribute('href');
  const expectedPath = href ? new URL(href, 'http://localhost').pathname : '';

  expect(expectedPath).toMatch(/^\/products\//);

  await page.route('https://cdn.shopify.com/**', async (route) => {
    if (route.request().resourceType() === 'image') {
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }

    await route.continue();
  });

  await productLink.click();

  await expect(page).toHaveURL((url) => url.pathname === expectedPath);

  const skeleton = page.getByRole('status', {name: 'Loading…'});
  await expect(skeleton).toBeVisible();
  await expect(page.getByRole('heading', {level: 1})).not.toBeVisible();

  await expect(skeleton).toBeHidden({timeout: 10_000});
  await expect(page.getByRole('heading', {level: 1})).toBeVisible();
  await expect(purchaseButton(page)).toBeVisible();

  const mainImage = page.locator('main img[fetchpriority="high"]').first();
  await expect(mainImage).toBeVisible();
  await expect
    .poll(() =>
      mainImage.evaluate(
        (image) =>
          (image as HTMLImageElement).complete &&
          (image as HTMLImageElement).naturalWidth > 0,
      ),
    )
    .toBe(true);
});
