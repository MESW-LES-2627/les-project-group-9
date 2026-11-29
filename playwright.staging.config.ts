import {defineConfig, devices} from '@playwright/test';

/**
 * Opt-in browser checks against the deployed STAGING storefront (US-078).
 * Never part of `npm run test:e2e` or CI: they reach Shopify's hosted login and
 * Google, which mock.shop and localhost cannot serve. See docs/testing.md.
 *
 * No extra headers are set: Playwright would send them to Shopify and Google
 * too, so an Oxygen auth token must never be configured here.
 */
const baseURL = process.env.STAGING_URL;
if (!baseURL?.startsWith('https://')) {
  throw new Error(
    'Set STAGING_URL to the public https:// URL of the staging storefront.',
  );
}

export default defineConfig({
  testDir: './tests/staging',
  testMatch: '**/*.staging.spec.ts',
  // One live run at a time against third-party pages.
  workers: 1,
  retries: 0,
  reporter: 'list',
  timeout: 60_000,
  use: {
    baseURL,
    locale: 'en-US',
    trace: 'retain-on-failure',
  },
  projects: [
    {name: 'desktop', use: {...devices['Desktop Chrome']}},
    {name: 'mobile', use: {...devices['Pixel 7']}},
  ],
});
