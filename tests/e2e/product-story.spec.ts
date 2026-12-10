import {expect, test, type Page} from '@playwright/test';
import {expectNoWcagViolations} from './support/a11y';
import {productLinks} from './support/catalog';
import {waitForProductPage} from './support/product';

// US-079. CI runs against mock.shop, which has no story sections, so this spec
// checks the standard product page the story layout must leave unchanged (plus
// the new availability line) and the shared accessibility scan. The story
// layout itself is covered deterministically by tests/components/product/
// (ProductPage, ProductStory, ProductForm purchase bar) and, on a real store with
// sections, by tests/staging/product-story.staging.spec.ts. No product names or
// prices are asserted.

const STORY = '[data-product-story]';
// The scan covers the product page content. The shared footer has a known contrast
// finding (its copyright line, text-white/45) that is outside US-079: see
// docs/product-story.md → Known limitations.
const PRODUCT_CONTENT = '#main-content';

async function openStandardProduct(page: Page): Promise<string> {
  for (const href of (await productLinks(page)).slice(0, 10)) {
    await page.goto(href);
    await waitForProductPage(page);
    if ((await page.locator(STORY).count()) === 0) return href;
  }
  throw new Error('Every product checked has story sections; this spec needs one without');
}

test('a product without story sections keeps the standard page', async ({page}) => {
  await openStandardProduct(page);

  await expect(page.locator(STORY)).toHaveCount(0);
  await expect(page.locator('[data-purchase-bar]')).toHaveCount(0);
  await expect(page.getByRole('heading', {name: 'Details & care'})).toHaveCount(0);

  // The accordions stay in the purchase panel.
  const panel = page.locator('[data-selected-variant-id]');
  await expect(panel.locator('details[data-care-status]')).toHaveCount(1);
});

test('the availability line under the price matches the Add to bag button', async ({page}) => {
  await openStandardProduct(page);

  const availability = page.locator('[data-availability]');
  await expect(availability).toBeVisible();
  const state = await availability.getAttribute('data-availability');
  if (state === 'in-stock') {
    await expect(availability).toHaveText('In stock');
    await expect(page.getByRole('button', {name: 'Add to bag'})).toBeEnabled();
  } else {
    await expect(availability).toHaveText('Sold out');
    await expect(page.getByRole('button', {name: 'Sold out'})).toBeDisabled();
  }
});

test('changing the variant keeps Back on the previous page', async ({page}) => {
  const hrefs = await productLinks(page);
  for (const href of hrefs.slice(0, 10)) {
    await page.goto('/collections/all');
    await page.goto(href);
    await waitForProductPage(page);
    const other = page
      .locator('[data-selected-variant-id] fieldset button[aria-pressed="false"]:not([disabled])')
      .first();
    if ((await other.count()) === 0) continue;

    const before = await page.locator('[data-selected-variant-id]').getAttribute('data-selected-variant-id');
    await other.click();
    await expect(page.locator('[data-selected-variant-id]')).not.toHaveAttribute('data-selected-variant-id', before ?? '');
    // Price and availability follow the same variant state.
    await expect(page.locator('[data-availability]')).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/collections\/all/);
    return;
  }
  test.skip(true, 'No product in the first ten has a second selectable variant');
});

test('the product page passes the WCAG A/AA scan', async ({page}) => {
  await openStandardProduct(page);
  await expectNoWcagViolations(page, PRODUCT_CONTENT);
});

test('the product page passes the WCAG A/AA scan on a phone', async ({page}) => {
  await page.setViewportSize({width: 375, height: 812});
  await openStandardProduct(page);
  await expectNoWcagViolations(page, PRODUCT_CONTENT);
});
