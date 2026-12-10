import {expect, test, type Page} from '@playwright/test';
import {expectNoWcagViolations} from '../e2e/support/a11y';

/**
 * US-079 staging verification against the deployed storefront (opt-in, never
 * in CI): `npm run test:staging:story`. Needs:
 *
 * - STAGING_URL: the https:// staging storefront (see playwright.staging.config.ts);
 * - STORY_STAGING_PRODUCT: handle of a product WITH story sections;
 * - STORY_BASELINE_PRODUCT (optional): handle of a comparable product without
 *   sections, for the LCP / gate-release comparison (budgets P1, P2).
 *
 * Read-only for Shopify data; the Add to bag test adds one line to this
 * browser's own cart, nothing else. It fails, rather than skips, when the
 * product has no sections. Results are recorded in docs/product-story.md.
 */
const PRODUCT = process.env.STORY_STAGING_PRODUCT;
const BASELINE = process.env.STORY_BASELINE_PRODUCT;
const STORY = '[data-product-story]';
const BAR = '[data-purchase-bar]';

test.beforeAll(() => {
  if (!PRODUCT) throw new Error('Set STORY_STAGING_PRODUCT to the handle of a product with story sections.');
});

async function openProduct(page: Page, handle = PRODUCT) {
  await page.goto(`/products/${handle}`);
  await expect(page.getByRole('heading', {level: 1})).toBeVisible({timeout: 20_000});
}

async function scrollThrough(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += Math.round(innerHeight / 3)) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
  });
}

test('the product shows its story and the Details & care band', async ({page}) => {
  await openProduct(page);
  const story = page.locator(STORY);
  await expect(story, 'STORY_STAGING_PRODUCT has no visible story sections').toHaveCount(1);
  expect(await story.locator('[data-story-section]').count()).toBeGreaterThan(0);
  await expect(page.getByRole('heading', {name: 'Details & care'})).toBeVisible();
  await expect(page.locator('[data-selected-variant-id] details[data-care-status]')).toHaveCount(0);
});

test('Add to bag works right away, before any scrolling or animation', async ({page}) => {
  await openProduct(page);
  const add = page.getByRole('button', {name: 'Add to bag'});
  test.skip((await add.count()) === 0, 'The selected variant is sold out');
  await add.click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('story images are lazy, sized and within the image budget', async ({page}, testInfo) => {
  const sizes = new Map<string, number>();
  page.on('response', async (response) => {
    if (response.request().resourceType() !== 'image') return;
    const length = Number(response.headers()['content-length'] ?? 0);
    sizes.set(response.url(), length || (await response.body().catch(() => Buffer.alloc(0))).length);
  });
  await openProduct(page);
  const images = page.locator(`${STORY} img`);
  for (const image of await images.all()) {
    await expect(image).toHaveAttribute('loading', 'lazy');
    await expect(image).toHaveAttribute('alt', /\S/);
    await expect(image).toHaveAttribute('width', /\d+/);
  }
  await scrollThrough(page);
  const used = await images.evaluateAll((items) => items.map((item) => (item as HTMLImageElement).currentSrc));
  const over = used.filter((src) => (sizes.get(src) ?? 0) > 200 * 1024);
  testInfo.annotations.push({type: 'story images (KB)', description: used.map((src) => Math.round((sizes.get(src) ?? 0) / 1024)).join(', ')});
  if (testInfo.project.name === 'mobile') expect(over, 'story images over 200 KB at phone width').toEqual([]);
});

test('layout stays stable through a full scroll (CLS ≤ 0.02)', async ({page}) => {
  await page.addInitScript(() => {
    (window as unknown as {cls: number}).cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Array<PerformanceEntry & {value: number; hadRecentInput: boolean}>) {
        if (!entry.hadRecentInput) (window as unknown as {cls: number}).cls += entry.value;
      }
    }).observe({type: 'layout-shift', buffered: true});
  });
  await openProduct(page);
  await scrollThrough(page);
  expect(await page.evaluate(() => (window as unknown as {cls: number}).cls)).toBeLessThanOrEqual(0.02);
});

test('reduced motion: no story animation runs', async ({browser, baseURL}) => {
  const reduced = await browser.newContext({baseURL, reducedMotion: 'reduce'});
  const page = await reduced.newPage();
  await openProduct(page);
  await scrollThrough(page);
  const count = () =>
    page.evaluate(
      () => document.getAnimations().filter((animation) => (animation as CSSAnimation).animationName === 'story-reveal').length,
    );
  expect(await count()).toBe(0);
  await reduced.close();
});

test('keyboard focus is never hidden by the header or the purchase bar', async ({page}) => {
  await openProduct(page);
  await page.locator('body').focus();
  const covered: string[] = [];
  for (let step = 0; step < 80; step++) {
    await page.keyboard.press('Tab');
    const problem = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null;
      if (!element || element === document.body) return null;
      if (element.closest('[role="dialog"], header')) return null;
      const rect = element.getBoundingClientRect();
      const header = document.querySelector('header')?.getBoundingClientRect();
      const bar = document.querySelector('[data-purchase-bar][data-visible="true"]');
      const barRect = bar && !bar.contains(element) ? bar.getBoundingClientRect() : null;
      const underHeader = header && rect.top < header.bottom && rect.bottom > header.top;
      const underBar = barRect && rect.bottom > barRect.top && rect.top < barRect.bottom;
      return underHeader || underBar ? element.outerHTML.slice(0, 80) : null;
    });
    if (problem) covered.push(problem);
  }
  expect(covered).toEqual([]);
});

test('phone bar: hidden until the main button has scrolled away, same form, hidden again on return', async ({page}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'The bar is only used on phones and short windows');
  await openProduct(page);
  const bar = page.locator(BAR);
  await expect(bar).toHaveAttribute('data-visible', 'false');

  const main = page.locator('[data-product-actions] button[type="submit"]').first();
  await main.evaluate((element) => window.scrollTo(0, element.getBoundingClientRect().bottom + window.scrollY));
  await expect(bar).toHaveAttribute('data-visible', 'true');
  const sameForm = await bar.locator('button[type="submit"]').evaluate(
    (button, mainForm) => (button as HTMLButtonElement).form === mainForm,
    await main.evaluateHandle((element) => (element as HTMLButtonElement).form),
  );
  expect(sameForm).toBe(true);

  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(bar).toHaveAttribute('data-visible', 'false');
});

test('no horizontal overflow', async ({page}) => {
  await openProduct(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test('WCAG A/AA scan', async ({page}) => {
  await openProduct(page);
  await scrollThrough(page);
  // Product page content; the shared footer's known contrast finding is outside US-079.
  await expectNoWcagViolations(page, '#main-content');
});

test('performance against the baseline product (P1, P2, P6)', async ({browser, baseURL}, testInfo) => {
  test.skip(!BASELINE, 'Set STORY_BASELINE_PRODUCT to compare against a product without sections');
  test.skip(testInfo.project.name !== 'mobile', 'Measured with the throttled phone profile');
  test.setTimeout(300_000);

  async function measure(handle: string) {
    const context = await browser.newContext({baseURL, viewport: {width: 412, height: 823}, isMobile: true, hasTouch: true});
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', {cacheDisabled: true});
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
    });
    await cdp.send('Emulation.setCPUThrottlingRate', {rate: 4});
    await page.addInitScript(() => {
      const store = {lcp: 0, blocking: 0};
      (window as unknown as {perf: typeof store}).perf = store;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) store.lcp = entry.startTime;
      }).observe({type: 'largest-contentful-paint', buffered: true});
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) store.blocking += Math.max(0, entry.duration - 50);
      }).observe({type: 'longtask', buffered: true});
    });
    const start = Date.now();
    await page.goto(`/products/${handle}`);
    await expect(page.getByRole('heading', {level: 1})).toBeVisible({timeout: 120_000});
    const gate = Date.now() - start;
    await page.waitForLoadState('networkidle').catch(() => {});
    const result = await page.evaluate(() => (window as unknown as {perf: {lcp: number; blocking: number}}).perf);
    await context.close();
    return {gate, ...result};
  }

  const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
  type Run = {gate: number; lcp: number; blocking: number};
  const runs: {story: Run[]; base: Run[]} = {story: [], base: []};
  for (let run = 0; run < 3; run++) {
    runs.base.push(await measure(BASELINE as string));
    runs.story.push(await measure(PRODUCT as string));
  }
  const summary = (key: 'gate' | 'lcp' | 'blocking') => ({
    story: Math.round(median(runs.story.map((r) => r[key]))),
    base: Math.round(median(runs.base.map((r) => r[key]))),
  });
  const gate = summary('gate');
  const lcp = summary('lcp');
  const blocking = summary('blocking');
  testInfo.annotations.push({type: 'medians (story / baseline, ms)', description: JSON.stringify({gate, lcp, blocking})});
  expect(lcp.story - lcp.base, 'P1 LCP').toBeLessThanOrEqual(100);
  expect(gate.story - gate.base, 'P2 gate release').toBeLessThanOrEqual(100);
  expect(blocking.story - blocking.base, 'P6 long-task blocking').toBeLessThanOrEqual(50);
});
