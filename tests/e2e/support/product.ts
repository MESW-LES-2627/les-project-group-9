import {expect, type Page} from '@playwright/test';

/**
 * The product route keeps its content hidden until the primary image has
 * loaded and decoded (or the 8s fallback fires).
 */
export async function waitForProductPage(page: Page) {
  await expect(
    page.getByRole('status', {name: 'Loading…'}),
  ).toBeHidden({timeout: 12_000});
  await expect(page.getByRole('heading', {level: 1})).toBeVisible();
}
