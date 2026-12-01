import {expect, test, type Page} from '@playwright/test';
import {waitForProductPage} from './support/product';

/**
 * Depends on store data: CI runs against mock.shop, which has no customization
 * metafields, so these tests skip unless a product has an engraving limit.
 */
async function firstEngravableProduct(page: Page) {
  await page.goto('/collections/all');

  const hrefs = await page
    .locator('a[href^="/products/"]')
    .evaluateAll((links) => [
      ...new Set(
        links.map((link) => (link.getAttribute('href') ?? '').split('?')[0]),
      ),
    ]);

  for (const href of hrefs.slice(0, 15)) {
    await page.goto(href);
    await waitForProductPage(page);
    if (!(await personalizeButton(page).count())) continue;

    // Personalize also opens for gem-colour-only products; look for the engraving field.
    const dialog = await openPersonalize(page);
    const hasEngraving = await dialog.locator('input[name="engraving"]').count();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    if (hasEngraving) return true;
  }

  return false;
}

function personalizeButton(page: Page) {
  return page.getByRole('button', {name: 'Personalize', exact: true});
}

/** Opens the Personalize dialog and returns it. */
async function openPersonalize(page: Page) {
  await personalizeButton(page).click();
  const dialog = page.getByRole('dialog', {name: 'Personalize'});
  await expect(dialog).toBeVisible();
  return dialog;
}

function addPersonalizedButton(page: Page) {
  return page.getByRole('button', {name: /Add personalized piece/});
}

async function engravingLimit(page: Page): Promise<number> {
  const counter = page
    .locator('[data-engraving-editor]')
    .getByText(/^\d+\/\d+$/)
    .first();
  const text = (await counter.textContent()) ?? '0/20';
  return Number(text.split('/')[1]);
}

test('a customizable product opens the engraving from a Personalize button', async ({
  page,
}) => {
  if (!(await firstEngravableProduct(page))) {
    test.skip(true, 'No product with engraving in this store');
  }

  await expect(page.locator('input[name="engraving"]')).toHaveCount(0);

  const dialog = await openPersonalize(page);

  await expect(dialog.getByText('Engraving').first()).toBeVisible();
  await expect(dialog.getByText('Optional').first()).toBeVisible();
  await expect(dialog.locator('input[name="engraving"]')).toBeVisible();
  await expect(
    dialog.locator('[data-engraving-editor]').getByText(/^\d+\/\d+$/).first(),
  ).toBeVisible();
  // A preselected gem colour is already a choice; without gems, an engraving is needed.
  const hasGems = (await dialog.getByRole('radio').count()) > 0;
  if (hasGems) {
    await expect(addPersonalizedButton(page)).toBeEnabled();
  } else {
    await expect(addPersonalizedButton(page)).toBeDisabled();
  }

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('the engraving previews and the personalized piece appears in the bag', async ({
  page,
}) => {
  if (!(await firstEngravableProduct(page))) {
    test.skip(true, 'No product with engraving in this store');
  }

  const dialog = await openPersonalize(page);
  const text = 'Zq7';
  await dialog.locator('input[name="engraving"]').fill(text);

  const editor = dialog.locator('[data-engraving-editor]');
  await expect(editor.getByText('Preview')).toBeVisible();
  await expect(editor.getByText(text, {exact: true})).toBeVisible();

  // Products with an engraving area also draw the text on the photo.
  const overlay = dialog.locator('[data-engraving-overlay]');
  if (await overlay.count()) await expect(overlay).toHaveText(text);

  const saved = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname.startsWith('/cart') &&
      response.request().method() === 'POST',
  );
  await addPersonalizedButton(page).click();
  expect((await saved).status()).toBe(200);
  await expect(dialog).toBeHidden();

  await page.goto('/cart');
  const cart = page.getByRole('region', {name: 'Cart page'});
  const line = cart.getByRole('listitem').filter({hasText: text}).first();

  await expect(line.getByText('Engraving', {exact: true})).toBeVisible();
  await expect(line.getByText(text, {exact: true})).toBeVisible();
});

test('too-long engraving shows a message and blocks the personalized add', async ({
  page,
}) => {
  if (!(await firstEngravableProduct(page))) {
    test.skip(true, 'No product with engraving in this store');
  }

  const dialog = await openPersonalize(page);
  const max = await engravingLimit(page);
  await dialog.locator('input[name="engraving"]').fill('X'.repeat(max + 1));

  await expect(
    dialog.getByText(new RegExp(`Engraving can be up to ${max} characters`)),
  ).toBeVisible();
  await expect(addPersonalizedButton(page)).toBeDisabled();
});

test('disallowed characters show a message and block the personalized add', async ({
  page,
}) => {
  if (!(await firstEngravableProduct(page))) {
    test.skip(true, 'No product with engraving in this store');
  }

  const dialog = await openPersonalize(page);
  await dialog.locator('input[name="engraving"]').fill('<');

  await expect(
    dialog.getByText(
      'Use letters, numbers, spaces and simple punctuation only.',
    ),
  ).toBeVisible();
  await expect(addPersonalizedButton(page)).toBeDisabled();
});
