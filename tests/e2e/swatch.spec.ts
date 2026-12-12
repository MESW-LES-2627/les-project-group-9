import {expect, test, type Page} from '@playwright/test';
import {waitForProductPage} from './support/product';

async function findProductWithOptions(page: Page) {
  await page.goto('/collections/all');

  const hrefs = await page
    .locator('a[href^="/products/"]')
    .evaluateAll((links) => [
      ...new Set(links.map((link) => link.getAttribute('href')!.split('?')[0])),
    ]);

  for (const href of hrefs.slice(0, 10)) {
    await page.goto(href);
    await waitForProductPage(page);

    // US-079: each option is a radio group in the purchase panel.
    const option = page
      .locator('[data-purchase-panel] fieldset')
      .getByRole('radio', {checked: false, disabled: false})
      .first();

    if (await option.count()) return option;
  }

  return null;
}

test('selecting an option updates the selected variant', async ({page}) => {
  const unselected = await findProductWithOptions(page);

  test.skip(!unselected, 'No product in the store has a selectable option');

  const value = await unselected!.getAttribute('value');
  const group = await unselected!.getAttribute('name');

  if (!value || !group) throw new Error('The option radio has no value');

  // Pin this radio: "the first unchecked one" changes once it is picked.
  const radio = page.locator(
    `[data-purchase-panel] input[type="radio"][name="${group}"][value="${value}"]`,
  );

  // The radio is visually hidden; its label is the click target.
  await radio.locator('xpath=ancestor::label[1]').click();

  await expect(radio).toBeChecked();
  await expect(page).toHaveURL((url) =>
    [...url.searchParams.values()].includes(value),
  );
});
