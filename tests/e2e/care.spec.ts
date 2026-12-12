import {expect, test, type Page} from '@playwright/test';
import {productLinks} from './support/catalog';
import {waitForProductPage} from './support/product';
import {expectTouchTarget} from './support/layout';

// US-077. Every product page has a "Care instructions" accordion. On mock.shop
// (CI) no care profile exists, so it shows the contact-for-advice message; on a
// store with an approved profile it shows the care topics. Texts of the states
// are covered by tests/components/product/CareInstructions.test.tsx and the
// rules by tests/unit/care.test.ts. No product names or prices are asserted.

const TITLE = 'Care instructions';
const CONTACT = 'Approved care instructions for this piece are not available yet.';
const FALLBACK_INTRO = 'General care guidance.';
const APPLIES_TO = /Written for the complete piece:/;
const MAX_PRODUCTS = 20;

function careSection(page: Page) {
  return page.locator('details[data-care-status]');
}

test('the care section opens from the keyboard and shows approved care or the contact message', async ({page}) => {
  const href = (await productLinks(page))[0];
  test.skip(!href, 'The catalog has no products');
  await page.goto(href);
  // Keyboard use needs the image gate lifted (the page is inert behind it).
  await waitForProductPage(page);

  const section = careSection(page);
  const summary = section.locator('summary', {hasText: TITLE});
  await expect(summary).toBeVisible();
  await expectTouchTarget(summary);
  await expect(section).not.toHaveAttribute('open', '');

  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(section).toHaveAttribute('open', '');

  const status = await section.getAttribute('data-care-status');
  if (status === 'contact') {
    await expect(section.getByText(CONTACT)).toBeVisible();
    await expect(section.locator('dt')).toHaveCount(0);
  } else {
    expect(['profile', 'fallback']).toContain(status);
    await expect(section.locator('dt').first()).toBeVisible();
    await expect(section.getByText(CONTACT)).toHaveCount(0);
    // A general fallback says so and names no materials; a product's own profile names them.
    if (status === 'fallback') {
      await expect(section.getByText(FALLBACK_INTRO)).toBeVisible();
      await expect(section.getByText(APPLIES_TO)).toHaveCount(0);
    } else {
      await expect(section.getByText(FALLBACK_INTRO)).toHaveCount(0);
    }
  }

  await page.keyboard.press('Enter');
  await expect(section).not.toHaveAttribute('open', '');
});

test('the care section fits a phone screen', async ({page}) => {
  await page.setViewportSize({width: 375, height: 812});
  const href = (await productLinks(page))[0];
  test.skip(!href, 'The catalog has no products');
  await page.goto(href);

  const section = careSection(page);
  await section.locator('summary').click();
  await expect(section).toHaveAttribute('open', '');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('a product with an approved care profile shows the care topics', async ({page}) => {
  const hrefs = (await productLinks(page)).slice(0, MAX_PRODUCTS);
  // The care status is server-rendered, so the HTML is enough to find a product.
  let found: string | undefined;
  for (const href of hrefs) {
    const html = await (await page.request.get(href)).text();
    if (html.includes('data-care-status="profile"')) {
      found = href;
      break;
    }
  }
  test.skip(!found, 'No product in this store has an approved care profile (e.g. mock.shop, or profiles not approved yet)');

  await page.goto(found as string);
  const section = careSection(page);
  await section.locator('summary').click();
  await expect(section.getByText('Cleaning', {exact: true})).toBeVisible();
  await expect(section.getByText(APPLIES_TO)).toBeVisible();
  await expect(section.getByText(FALLBACK_INTRO)).toHaveCount(0);
  await expect(section.getByText(CONTACT)).toHaveCount(0);
});
