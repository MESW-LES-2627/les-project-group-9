import {expect, test, type Page} from '@playwright/test';
import {seriousViolations} from './support/a11y';
import {expectTouchTarget} from './support/layout';

// US-080: the homepage hero is complete and usable before any motion, with
// accessible slideshow controls and a static equivalent for reduced motion or
// when JavaScript is unavailable. No product names or prices.

function slideshow(page: Page) {
  return page.getByRole('region', {name: 'Top-selling products'});
}

function activeSlide(page: Page) {
  return slideshow(page).getByRole('link', {name: /^View /});
}

/** The product the slideshow shows now. */
async function activeHref(page: Page): Promise<string> {
  const href = await activeSlide(page).getAttribute('href');
  if (!href) throw new Error('The active slide has no link');
  return href;
}

/** Longer than one autoplay step (5 s): checks that nothing advances. */
const LONGER_THAN_ONE_SLIDE_MS = 5600;

test.describe('homepage hero', () => {
  test.beforeEach(async ({page}) => {
    await page.goto('/');
  });

  test('shows the content at once and can be paused and resumed', async ({
    page,
  }) => {
    await expect(page.getByRole('heading', {level: 1})).toBeVisible();
    await expect(
      page.getByRole('main').getByRole('link', {name: /^Explore the collection$/}),
    ).toBeVisible();
    await expect(slideshow(page)).toBeVisible();

    const first = await activeHref(page);

    const pause = slideshow(page).getByRole('button', {name: 'Pause slideshow'});
    await expect(pause).toBeVisible();
    await expectTouchTarget(pause);
    await pause.click();

    const play = slideshow(page).getByRole('button', {name: 'Play slideshow'});
    await expect(play).toBeVisible();
    // Hover and focus inside also pause the slideshow, so both leave it first:
    // only the Pause control can be what keeps it still.
    await page.mouse.move(0, 0);
    await play.evaluate((button) => (button as HTMLElement).blur());
    // A real wait: proving that nothing happens takes the full autoplay step.
    await page.waitForTimeout(LONGER_THAN_ONE_SLIDE_MS);
    await expect(activeSlide(page)).toHaveAttribute('href', first);

    await play.click();
    await expect(activeSlide(page)).not.toHaveAttribute('href', first, {
      timeout: 8000,
    });
  });

  test('has keyboard-operable controls with 44px targets and no axe violations', async ({
    page,
  }) => {
    const show = slideshow(page);
    for (const button of await show.getByRole('button').all()) {
      await expectTouchTarget(button);
    }

    const first = await activeHref(page);
    const next = show.getByRole('button', {name: 'Next slide'});
    await next.focus();
    await page.keyboard.press('Enter');
    await expect(activeSlide(page)).not.toHaveAttribute('href', first);

    const choose = show.getByRole('group', {name: 'Choose a slide'});
    await choose.getByRole('button').first().focus();
    await page.keyboard.press('Enter');
    await expect(activeSlide(page)).toHaveAttribute('href', first);

    expect(await seriousViolations(page, ['[data-hero]'])).toEqual([]);
  });
});

test.describe('homepage hero on a phone', () => {
  test.use({viewport: {width: 375, height: 812}, hasTouch: true});

  test('fits without sideways scrolling and changes slides on a touch swipe', async ({
    page,
  }) => {
    await page.goto('/');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    const show = slideshow(page);
    await expect(show).toBeVisible();
    for (const button of await show.getByRole('button').all()) {
      await expectTouchTarget(button);
    }

    const first = await activeHref(page);
    await show.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const y = rect.top + rect.height / 2;
      element.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          pointerType: 'touch',
          pointerId: 1,
          clientX: rect.left + rect.width * 0.8,
          clientY: y,
        }),
      );
      element.dispatchEvent(
        new PointerEvent('pointerup', {
          bubbles: true,
          pointerType: 'touch',
          pointerId: 1,
          clientX: rect.left + rect.width * 0.2,
          clientY: y,
        }),
      );
    });

    await expect(activeSlide(page)).not.toHaveAttribute('href', first);

    // A swipe fires no click, but Enter on the slide must still open it.
    const swipedTo = await activeHref(page);
    await activeSlide(page).focus();
    await page.keyboard.press('Enter');
    // The product page then adds the selected options to the query string.
    await expect(page).toHaveURL(new RegExp(`${swipedTo}(\\?|$)`));
  });
});

test.describe('homepage hero with reduced motion', () => {
  test.use({reducedMotion: 'reduce'});

  test('is static with manual controls and no autoplay or pause control', async ({
    page,
  }) => {
    await page.goto('/');

    const show = slideshow(page);
    await expect(show).toBeVisible();
    await expect(show.getByRole('button', {name: 'Pause slideshow'})).toHaveCount(0);
    await expect(show.getByRole('button', {name: 'Play slideshow'})).toHaveCount(0);

    const first = await activeHref(page);
    await page.waitForTimeout(LONGER_THAN_ONE_SLIDE_MS);
    await expect(activeSlide(page)).toHaveAttribute('href', first);

    await show.getByRole('button', {name: 'Next slide'}).click();
    await expect(activeSlide(page)).not.toHaveAttribute('href', first);
  });
});

test.describe('homepage hero without JavaScript', () => {
  test.use({javaScriptEnabled: false});

  test('keeps the static hero content and links working', async ({page}) => {
    await page.goto('/');

    await expect(page.getByRole('heading', {level: 1})).toBeVisible();
    const cta = page
      .getByRole('main')
      .getByRole('link', {name: /^Explore the collection$/});
    await expect(cta).toBeVisible();
    await expect(slideshow(page)).toBeVisible();
    await expect(activeSlide(page)).toBeVisible();

    await cta.click();
    await expect(page).toHaveURL(/\/collections\//);
  });
});
