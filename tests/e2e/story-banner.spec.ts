import {expect, test, type Page} from '@playwright/test';
import {seriousViolations} from './support/a11y';

// US-080: the homepage story banner reveals its copy and drifts its image on
// scroll using native view timelines; reduced motion gets the static banner,
// with the same content and working CTA. No product names or prices.

function story(page: Page) {
  return page.locator('[data-story]');
}

async function storyAnimationNames(page: Page) {
  return page.evaluate(() =>
    document
      .getAnimations()
      .map((animation) => (animation as CSSAnimation).animationName)
      .filter(
        (name): name is string =>
          typeof name === 'string' && name.startsWith('story-'),
      ),
  );
}

/** Two scroll positions across the banner's entry, plus the transforms there. */
async function storyScrollSamples(page: Page) {
  const metrics = await page.evaluate(() => {
    const banner = document.querySelector('[data-story]');
    if (!banner) throw new Error('Story banner missing');
    const rect = banner.getBoundingClientRect();
    return {
      top: window.scrollY + rect.top,
      height: rect.height,
      viewport: window.innerHeight,
      max: document.documentElement.scrollHeight - window.innerHeight,
    };
  });
  const entryStart = metrics.top - metrics.viewport;
  const early = Math.min(
    metrics.max,
    Math.max(
      0,
      Math.round(
        entryStart + Math.min(metrics.height, metrics.viewport) * 0.12,
      ),
    ),
  );
  const later = Math.min(
    metrics.max,
    Math.max(early + 1, Math.round(metrics.top + metrics.height * 0.5)),
  );

  const transformsAt = (y: number) =>
    page.evaluate(async (target) => {
      document.documentElement.style.setProperty(
        'scroll-behavior',
        'auto',
        'important',
      );
      window.scrollTo(0, target);
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      const image = document.querySelector<HTMLElement>('[data-story-media]');
      const copy = document.querySelector<HTMLElement>(
        "[data-story-rise='2']",
      );
      return {
        image: image ? getComputedStyle(image).transform : null,
        copy: copy ? getComputedStyle(copy).transform : null,
      };
    }, y);

  return {early: await transformsAt(early), later: await transformsAt(later)};
}

test('drifts the image and rises the copy on scroll with normal motion', async ({
  page,
}) => {
  await page.goto('/');
  const banner = story(page);
  await banner.scrollIntoViewIfNeeded();

  await expect(banner.getByRole('heading', {level: 2})).toBeVisible();
  const cta = banner.getByRole('link', {name: /Discover the collection/i});
  await expect(cta).toBeVisible();

  const names = await storyAnimationNames(page);
  expect(names).toEqual(
    expect.arrayContaining(['story-drift', 'story-rise', 'story-spark']),
  );

  // The view timeline must follow the page scroll, not the homepage wrapper.
  const {early, later} = await storyScrollSamples(page);
  expect(early.image).toBeTruthy();
  expect(early.copy).toBeTruthy();
  expect(early.image).not.toBe(later.image);
  expect(early.copy).not.toBe(later.copy);

  expect(await seriousViolations(page, ['[data-story]'])).toEqual([]);

  await cta.click();
  await expect(page).toHaveURL(/\/collections\//);
});

test.describe('with reduced motion', () => {
  test.use({reducedMotion: 'reduce'});

  test('keeps the story banner static and usable', async ({page}) => {
    await page.goto('/');
    const banner = story(page);
    await banner.scrollIntoViewIfNeeded();

    await expect(banner.getByRole('heading', {level: 2})).toBeVisible();
    await expect(
      banner.getByRole('link', {name: /Discover the collection/i}),
    ).toBeVisible();
    expect(await storyAnimationNames(page)).toEqual([]);
    const {early, later} = await storyScrollSamples(page);
    expect(early).toEqual(later);
    expect(early.image).toBe('none');
    expect(early.copy).toBe('none');
  });
});

test.describe('on a phone', () => {
  test.use({viewport: {width: 375, height: 812}, hasTouch: true});

  test('fits without sideways scrolling and keeps the CTA reachable', async ({
    page,
  }) => {
    await page.goto('/');
    const banner = story(page);
    await banner.scrollIntoViewIfNeeded();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
    await expect(
      banner.getByRole('link', {name: /Discover the collection/i}),
    ).toBeVisible();
  });
});
