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
