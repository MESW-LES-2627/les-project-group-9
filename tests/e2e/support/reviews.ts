import {expect, type Page} from '@playwright/test';
import {productLinks} from './catalog';
import {waitForProductPage} from './product';

const MAX_PRODUCTS = 15;

/** The reviews section of a product page. */
export function reviewsSection(page: Page) {
  return page.locator('#reviews');
}

/**
 * Opens the first product with (or without) fixture reviews that also passes
 * `accept`, and returns its path; `null` when the catalog has none.
 */
export async function findReviewedProduct(
  page: Page,
  reviewed: boolean,
  accept: (page: Page) => Promise<boolean> = async () => true,
): Promise<string | null> {
  for (const href of (await productLinks(page)).slice(0, MAX_PRODUCTS)) {
    await page.goto(href);
    await waitForProductPage(page);
    await expect(reviewsSection(page).locator('h2')).toBeVisible();
    const hasReviews = (await reviewsSection(page).locator('select').count()) > 0;
    if (hasReviews === reviewed && (await accept(page))) return new URL(href, page.url()).pathname;
  }
  return null;
}
