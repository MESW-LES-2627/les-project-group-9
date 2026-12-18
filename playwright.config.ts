import {defineConfig, devices} from '@playwright/test';
import {REVIEWS_FIXTURE_FLAG} from './tests/e2e/fixtures/reviews-fixture-plugin';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:3000',
    // The storefront negotiates its language from Accept-Language, so pin the
    // browser language; specs that test Portuguese set their own locale.
    locale: 'en-US',
    trace: 'on-first-retry',
  },
  projects: [{name: 'chromium', use: {...devices['Desktop Chrome']}}],
  webServer: {
    command: 'npm run preview',
    // Builds with fixed reviews (docs/testing.md → Review fixture). Only here:
    // no workflow or deployment sets this.
    env: {[REVIEWS_FIXTURE_FLAG]: '1'},
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
