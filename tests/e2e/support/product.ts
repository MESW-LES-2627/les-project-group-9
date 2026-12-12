import {expect, type Page} from '@playwright/test';

/**
 * The product route keeps its content hidden and inert behind a skeleton until
 * the primary image has loaded and decoded (or the 8s fallback fires). Wait
 * for the gate to lift before using the keyboard or reading focus: on an inert
 * page focus does not move.
 */
export async function waitForProductPage(page: Page) {
  await expect(page.getByRole('heading', {level: 1})).toBeVisible({
    timeout: 12_000,
  });
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, {
    timeout: 12_000,
  });
}

/** The purchase panel of the product page (gallery excluded). */
export function purchasePanel(page: Page) {
  return page.locator('[data-purchase-panel]');
}

/**
 * The panel's Add to bag (or Sold out) button. Scoped to the panel because the
 * compact purchase bar mirrors the same button: it can show for a moment while
 * the page scrolls back to the top after a client-side navigation.
 */
export function purchaseButton(page: Page) {
  return purchasePanel(page).getByRole('button', {
    name: /^(Add to bag|Sold out)$/,
  });
}
