/**
 * US-078 on the deployed staging storefront, desktop and mobile: Shopify's
 * hosted login offers Google next to the email code, Google opens, and Back
 * returns to the hosted login and then to the store home page.
 *
 * No credentials are entered and nobody signs in. Not part of `npm run test:e2e`
 * or CI:
 *
 *   STAGING_URL=https://<staging-storefront> npm run test:staging:google-sign-in
 */
import {expect, test, type Page} from '@playwright/test';

const GOOGLE_HOST = 'accounts.google.com';
const THIRD_PARTY_TIMEOUT = 20_000;

/** Shopify owns the hosted page and its wording, so match the provider name only. */
function googleButton(page: Page) {
  return page
    .getByRole('button', {name: /google/i})
    .or(page.getByRole('link', {name: /google/i}))
    .first();
}

/** Opens login from the header (desktop) or the menu drawer (mobile). */
async function startLogin(page: Page, isMobile: boolean) {
  if (isMobile) {
    await page.getByRole('button', {name: 'Open menu'}).click();
    await page.getByRole('link', {name: 'My account'}).click();
  } else {
    await page.getByRole('link', {name: 'Account', exact: true}).click();
  }
}

test('Google sign-in opens from the hosted login and Back returns to the store', async ({
  page,
  isMobile,
}) => {
  await page.goto('/');
  const storeHost = new URL(page.url()).host;

  await startLogin(page, isMobile);

  // Shopify's hosted login: Google is offered and the email code is kept.
  await expect(googleButton(page)).toBeVisible({timeout: THIRD_PARTY_TIMEOUT});
  expect(new URL(page.url()).host).not.toBe(storeHost);
  await expect(page.getByRole('textbox', {name: /e-?mail/i})).toBeVisible();

  await googleButton(page).click();
  await page.waitForURL((url) => url.host === GOOGLE_HOST, {
    timeout: THIRD_PARTY_TIMEOUT,
  });

  // Leaving Google returns to the hosted login, so the shopper can retry.
  await page.goBack();
  await expect(googleButton(page)).toBeVisible({timeout: THIRD_PARTY_TIMEOUT});
  await expect(page.getByRole('textbox', {name: /e-?mail/i})).toBeVisible();

  // One more step back leaves the flow without a session, on the home page.
  await page.goBack();
  await page.waitForURL(
    (url) => url.host === storeHost && url.pathname === '/',
    {timeout: THIRD_PARTY_TIMEOUT},
  );
});
