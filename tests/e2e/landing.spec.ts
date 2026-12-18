import {expect, test} from '@playwright/test';
import {seriousViolations} from './support/a11y';
import {expectTouchTarget} from './support/layout';
import {horizontalScrollWhenSettled} from './support/scroll';

// US-080 landing refresh: editorial featured product showcase, collections
// scroll rail and the hero scroll cue. Runs on any catalog; no product names
// or prices are asserted.

test.describe('landing page browsing', () => {
  test.beforeEach(async ({page}) => {
    await page.goto('/');
  });

  test('the scroll cue jumps to the featured products', async ({page}) => {
    const cue = page.getByRole('link', {name: 'Discover the edit'});
    await expect(cue).toHaveAttribute('href', '#featured');
    await cue.click();
    await expect(page).toHaveURL(/#featured$/);
    await expect(page.locator('#featured')).toBeInViewport();
  });

  test('featured products showcase and collections rail have no axe violations', async ({
    page,
  }) => {
    const featured = page.locator('#featured');
    await featured.scrollIntoViewIfNeeded();
    await expect(featured.getByRole('heading', {level: 2})).toBeVisible();

    const cards = featured.locator('[data-landing-reveal]');
    const cardCount = await cards.count();
    expect(cardCount).toBeGreaterThan(0);
    if (cardCount > 1) {
      await expect(cards.first()).toContainText(/./);
    }

    const rail = page.getByRole('group', {name: 'Explore the collections'});
    await rail.scrollIntoViewIfNeeded();
    await expect(rail).toBeVisible();

    expect(
      await seriousViolations(page, [
        '#featured',
        'section[aria-labelledby="collections-heading"]',
      ]),
    ).toEqual([]);
  });

  test('collections rail scrolls with its previous and next controls', async ({
    page,
  }) => {
    const rail = page.getByRole('group', {name: 'Explore the collections'});
    await rail.scrollIntoViewIfNeeded();
    const previous = page.getByRole('button', {name: 'Scroll back'});
    const next = page.getByRole('button', {name: 'Scroll forward'});
    await expectTouchTarget(next);
    await expectTouchTarget(previous);
    await expect(previous).toBeDisabled();

    if (await next.isDisabled()) {
      test.skip(true, 'Not enough collections to overflow the rail');
    }

    await next.click();
    await expect
      .poll(() => rail.evaluate((element) => element.scrollLeft))
      .toBeGreaterThan(0);
    await expect(previous).toBeEnabled();
  });

  test('collections rail auto-scrolls while the mouse rests near its edges', async ({
    page,
  }) => {
    const rail = page.getByRole('group', {name: 'Explore the collections'});
    await rail.scrollIntoViewIfNeeded();
    const canOverflow = await rail.evaluate(
      (element) => element.scrollWidth > element.clientWidth,
    );
    test.skip(!canOverflow, 'Not enough collections to overflow the rail');

    await rail.evaluate((element) => {
      element.scrollLeft = 0;
    });
    const box = await rail.boundingBox();
    if (!box) throw new Error('The collections rail has no box');

    // Half the way, at most 300px: a rail that only just overflows still counts.
    const target = await rail.evaluate((element) =>
      Math.min(300, (element.scrollWidth - element.clientWidth) / 2),
    );
    await page.mouse.move(box.x + box.width - 20, box.y + box.height / 2);
    await expect
      .poll(() => rail.evaluate((element) => element.scrollLeft), {
        timeout: 3000,
      })
      .toBeGreaterThan(target);

    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    // Snap returns once auto-scroll stops; wait for it, then it must stay put.
    const stopped = await horizontalScrollWhenSettled(rail);
    expect(stopped).toBeGreaterThan(0);
    expect(
      Math.abs((await horizontalScrollWhenSettled(rail)) - stopped),
    ).toBeLessThanOrEqual(1);

    await page.mouse.move(box.x + 20, box.y + box.height / 2);
    await expect
      .poll(() => rail.evaluate((element) => element.scrollLeft), {
        timeout: 3000,
      })
      .toBeLessThan(stopped);
    await page.mouse.move(0, 0);
  });

  test('collections rail scrolls sideways with the mouse wheel and drag', async ({
    page,
  }) => {
    const rail = page.getByRole('group', {name: 'Explore the collections'});
    await rail.scrollIntoViewIfNeeded();
    const canOverflow = await rail.evaluate(
      (element) => element.scrollWidth > element.clientWidth,
    );
    test.skip(!canOverflow, 'Not enough collections to overflow the rail');

    await rail.evaluate((element) => {
      element.scrollLeft = 0;
    });
    const box = await rail.boundingBox();
    if (!box) throw new Error('The collections rail has no box');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 260);
    await expect
      .poll(() => rail.evaluate((element) => element.scrollLeft))
      .toBeGreaterThan(0);

    await rail.evaluate((element) => {
      element.scrollLeft = 0;
    });
    await page.mouse.move(
      box.x + box.width * 0.75,
      box.y + box.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      box.x + box.width * 0.25,
      box.y + box.height / 2,
      {steps: 8},
    );
    await page.mouse.up();
    await expect
      .poll(() => rail.evaluate((element) => element.scrollLeft))
      .toBeGreaterThan(0);
  });
});

test.describe('landing page browse rails on a phone', () => {
  test.use({viewport: {width: 375, height: 812}, hasTouch: true});

  test('featured products scroll horizontally without sideways page scrolling', async ({
    page,
  }) => {
    await page.goto('/');

    const featured = page.locator('#featured');
    await featured.scrollIntoViewIfNeeded();
    const cards = featured.locator('[data-landing-reveal]');
    await expect(cards.first()).toBeVisible();

    if ((await cards.count()) > 1) {
      const rail = cards.first().locator('xpath=..');
      const overflowX = await rail.evaluate(
        (element) => getComputedStyle(element).overflowX,
      );
      expect(['auto', 'scroll']).toContain(overflowX);

      const canScroll = await rail.evaluate(
        (element) => element.scrollWidth > element.clientWidth,
      );
      if (canScroll) {
        await rail.evaluate((element) => {
          element.scrollLeft = 260;
        });
        await expect
          .poll(() => rail.evaluate((element) => element.scrollLeft))
          .toBeGreaterThan(0);
      }
    }

    const collectionsRail = page.getByRole('group', {
      name: 'Explore the collections',
    });
    await collectionsRail.scrollIntoViewIfNeeded();
    await expect(collectionsRail).toBeVisible();
    for (const button of await page
      .getByRole('button', {name: /^Scroll (back|forward)$/})
      .all()) {
      await expectTouchTarget(button);
    }

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
