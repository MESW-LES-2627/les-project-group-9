import {expect, test, type Page} from '@playwright/test';
import {productLinks} from './support/catalog';
import {waitForProductPage} from './support/product';
import {seriousViolations} from './support/a11y';
import {waitForScrollToSettle} from './support/scroll';

// US-079: the redesigned product page. Runs on any catalog (mock.shop in CI):
// products are found by what their page offers, and nothing asserts product
// names or prices.

const MAX_PRODUCTS = 15;

// Finding a product with the right media or options can visit several pages,
// each behind the image gate; give the search room on a slow local preview.
test.describe.configure({timeout: 90_000});

function gallery(page: Page) {
  return page.getByRole('region', {name: 'Product images'});
}

function panel(page: Page) {
  return page.locator('[data-purchase-panel]');
}

/** Opens the first product whose page satisfies `accept`, or returns null. */
async function findProduct(
  page: Page,
  accept: (page: Page) => Promise<boolean>,
): Promise<string | null> {
  const hrefs = await productLinks(page);
  for (const href of hrefs.slice(0, MAX_PRODUCTS)) {
    await page.goto(href);
    await waitForProductPage(page);
    if (await accept(page)) return href;
  }
  return null;
}

async function mediaCount(page: Page) {
  return Number((await gallery(page).getAttribute('data-gallery-count')) ?? 0);
}

async function canAddToBag(page: Page) {
  return (
    (await panel(page).getByRole('button', {name: 'Add to bag'}).count()) > 0
  );
}

test.describe('product page gallery (desktop)', () => {
  test('lays the images out without an empty cell and the rail jumps to an image', async ({
    page,
  }) => {
    const href = await findProduct(
      page,
      async (p) => (await mediaCount(p)) >= 3,
    );
    test.skip(!href, 'No product in the catalog has three or more images');

    const spans = await gallery(page)
      .locator('[data-frame]')
      .evaluateAll((frames) =>
        frames.map((frame) => (frame as HTMLElement).dataset.span),
      );
    expect(spans[0]).toBe('2');
    expect(spans.filter((span) => span === '1').length % 2).toBe(0);

    const rail = page.getByRole('navigation', {name: 'Jump to an image'});
    const entries = rail.getByRole('button');
    await expect(entries).toHaveCount(spans.length);
    await expect(entries.first()).toHaveAttribute('aria-current', 'true');

    const last = spans.length - 1;
    await entries.nth(last).click();
    await waitForScrollToSettle(page);
    await expect(
      gallery(page).locator(`[data-frame][data-index="${last}"]`),
    ).toBeInViewport();
  });

  test('opens the zoom view from the keyboard and returns focus on Escape', async ({
    page,
  }) => {
    const href = await findProduct(
      page,
      async (p) => (await mediaCount(p)) >= 1,
    );
    test.skip(!href, 'No product in the catalog has an image');

    const zoom = gallery(page).getByRole('button', {
      name: /^Zoom image 1 of \d+$/,
    });
    await zoom.focus();
    await page.keyboard.press('Enter');

    const dialog = page.getByRole('dialog', {name: /, image 1 of \d+$/});
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', {name: 'Zoom in'})).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(zoom).toBeFocused();
  });

  test('changes the variant from the keyboard with the arrow keys, in place', async ({
    page,
  }) => {
    const href = await findProduct(
      page,
      async (p) =>
        (await panel(p)
          .locator('fieldset input[type="radio"]:not(:checked):not(:disabled)')
          .count()) > 0,
    );
    test.skip(
      !href,
      'No product in the catalog has a second selectable option value',
    );

    const group = panel(page)
      .locator('fieldset', {
        has: page.locator('input[type="radio"]:not(:checked):not(:disabled)'),
      })
      .first();
    const before = page.url();
    const radios = group.locator('input[type="radio"]');
    const checked = group.locator('input[type="radio"]:checked');
    await checked.focus();
    const startValue = await checked.getAttribute('value');
    await page.keyboard.press('ArrowRight');

    await expect(page).not.toHaveURL(before);
    await expect(
      group.locator('input[type="radio"]:checked'),
    ).not.toHaveAttribute('value', startValue ?? '');
    await expect(radios.and(page.locator(':focus'))).toHaveCount(1);
    // In place: the page did not scroll back to the top.
    expect(new URL(page.url()).pathname).toBe(new URL(before).pathname);
  });
});

test.describe('purchase (desktop)', () => {
  test('adds to the bag right away, before any motion has finished', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      reducedMotion: 'no-preference',
      locale: 'en-US',
    });
    const page = await context.newPage();
    const href = await findProduct(page, canAddToBag);
    test.skip(!href, 'No product in the catalog can be added to the bag');

    await page.goto(href!);
    await waitForProductPage(page);
    const added = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.startsWith('/cart') &&
        response.request().method() === 'POST',
    );
    await panel(page).getByRole('button', {name: 'Add to bag'}).click();
    await added;
    await expect(
      page.getByRole('link', {name: /^Open cart with 1 item$/}),
    ).toBeAttached();
    await context.close();
  });

  test('shows the compact bar once Add to bag scrolls away, and adds from it', async ({
    page,
  }) => {
    const href = await findProduct(page, canAddToBag);
    test.skip(!href, 'No product in the catalog can be added to the bag');

    const bar = page.getByRole('region', {name: 'Quick purchase'});
    await expect(page.locator('[data-compact-bar]')).toHaveAttribute(
      'data-compact-bar',
      'hidden',
    );

    await page.locator('#reviews').scrollIntoViewIfNeeded();
    await waitForScrollToSettle(page);
    await expect(bar).toBeVisible();

    const added = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.startsWith('/cart') &&
        response.request().method() === 'POST',
    );
    await bar.getByRole('button', {name: 'Add to bag'}).click();
    await added;

    await page.evaluate(() => window.scrollTo(0, 0));
    await waitForScrollToSettle(page);
    await expect(page.locator('[data-compact-bar]')).toHaveAttribute(
      'data-compact-bar',
      'hidden',
    );
  });

  test('never hides a focused element under the header or the compact bar', async ({
    page,
  }) => {
    const href = await findProduct(page, canAddToBag);
    test.skip(!href, 'No product in the catalog can be added to the bag');

    await page.locator('#reviews').scrollIntoViewIfNeeded();
    await waitForScrollToSettle(page);
    await expect(page.locator('[data-compact-bar]')).toHaveAttribute(
      'data-compact-bar',
      'shown',
    );
    await page.locator('#reviews').focus();

    const hidden: string[] = [];
    for (const key of [
      ...Array(30).fill('Shift+Tab'),
      ...Array(30).fill('Tab'),
    ]) {
      await page.keyboard.press(key);
      await waitForScrollToSettle(page);
      const problem = await page.evaluate(() => {
        const element = document.activeElement as HTMLElement | null;
        if (!element || element === document.body) return null;
        if (
          element.closest('header, footer, [data-compact-bar], [role="dialog"]')
        )
          return null;
        const target = element.matches('input')
          ? (element.closest('label') ?? element)
          : element;
        const box = target.getBoundingClientRect();
        if (box.height === 0) return null;
        const header = document
          .querySelector('header')
          ?.getBoundingClientRect();
        const bar = document
          .querySelector('[data-compact-bar="shown"]')
          ?.getBoundingClientRect();
        const underHeader = header ? box.top < header.bottom - 1 : false;
        const underBar = bar ? box.bottom > bar.top + 1 : false;
        return underHeader || underBar
          ? `${element.tagName} ${element.getAttribute('aria-label') ?? element.textContent?.trim().slice(0, 30)}`
          : null;
      });
      if (problem) hidden.push(problem);
    }
    expect(hidden).toEqual([]);
  });
});

test.describe('motion', () => {
  test('drifts the images on scroll, and not at all with reduced motion', async ({
    browser,
  }) => {
    const animations = async (reducedMotion: 'reduce' | 'no-preference') => {
      const context = await browser.newContext({
        reducedMotion,
        locale: 'en-US',
      });
      const page = await context.newPage();
      const href = await findProduct(
        page,
        async (p) => (await mediaCount(p)) >= 1,
      );
      if (!href) {
        await context.close();
        return null;
      }
      const count = await page.evaluate(
        () =>
          document
            .getAnimations()
            .filter(
              (animation) =>
                (animation as CSSAnimation).animationName === 'pdp-parallax',
            ).length,
      );
      await context.close();
      return count;
    };

    const reduced = await animations('reduce');
    test.skip(reduced === null, 'No product in the catalog has an image');
    expect(reduced).toBe(0);
    // Chromium supports scroll-driven animations: the decorative drift runs.
    expect(await animations('no-preference')).toBeGreaterThan(0);
  });
});

test.describe('phone (375px, touch)', () => {
  test.use({
    viewport: {width: 375, height: 812},
    hasTouch: true,
    isMobile: true,
  });

  test('swipes through a strip without page overflow and taps an image to zoom', async ({
    page,
  }) => {
    const href = await findProduct(
      page,
      async (p) => (await mediaCount(p)) >= 2,
    );
    test.skip(!href, 'No product in the catalog has two or more images');

    await expect(
      page.getByRole('navigation', {name: 'Jump to an image'}),
    ).toBeHidden();
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    const strip = gallery(page).locator('[data-frame]').first().locator('..');
    const scrollable = await strip.evaluate(
      (element) => element.scrollWidth > element.clientWidth,
    );
    expect(scrollable).toBe(true);

    await gallery(page)
      .locator('[data-frame][data-index="0"] [data-zoom]')
      .tap();
    const dialog = page.getByRole('dialog', {name: /, image 1 of \d+$/});
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('keeps every purchase control at least 44px', async ({page}) => {
    const href = await findProduct(page, canAddToBag);
    test.skip(!href, 'No product in the catalog can be added to the bag');

    const small = await panel(page).evaluate((root) =>
      [
        ...root.querySelectorAll<HTMLElement>(
          'button, a[href], summary, label:has(input[type="radio"])',
        ),
      ]
        .filter((element) => element.offsetParent !== null)
        .map((element) => {
          // For a radio value the whole label is the target.
          const box = element.getBoundingClientRect();
          return {
            name: element.textContent?.trim().slice(0, 30) ?? element.tagName,
            width: box.width,
            height: box.height,
          };
        })
        .filter(({width, height}) => width < 44 || height < 44),
    );
    expect(small).toEqual([]);
  });
});

test.describe('languages', () => {
  for (const [locale, galleryName, about] of [
    ['pt-PT', 'Imagens do produto', 'Sobre esta peça'],
    ['fr-FR', 'Images du produit', 'À propos de cette pièce'],
  ] as const) {
    test(`${locale}: the gallery and sections speak the shopper's language`, async ({
      browser,
    }) => {
      const context = await browser.newContext({locale});
      const page = await context.newPage();
      const hrefs = await productLinks(page);
      await page.goto(hrefs[0]);
      await expect(page.getByRole('heading', {level: 1})).toBeVisible({
        timeout: 12_000,
      });
      await expect(page.getByRole('region', {name: galleryName})).toBeVisible();
      const hasDescription =
        (await page.locator('[data-description]').count()) > 0;
      if (hasDescription) {
        await expect(page.getByRole('heading', {name: about})).toBeVisible();
      }
      await context.close();
    });
  }
});

test.describe('accessibility', () => {
  test('the redesigned areas have no serious or critical axe violations', async ({
    page,
  }) => {
    const href = await findProduct(page, canAddToBag);
    test.skip(!href, 'No product in the catalog can be added to the bag');

    expect(await seriousViolations(page, ['[data-product-page]'])).toEqual([]);

    await page.locator('#reviews').scrollIntoViewIfNeeded();
    await waitForScrollToSettle(page);
    await expect(page.locator('[data-compact-bar]')).toHaveAttribute(
      'data-compact-bar',
      'shown',
    );
    const areas = ['[data-compact-bar]'];
    if (await page.locator('[data-description]').count())
      areas.push('[data-description]');
    expect(await seriousViolations(page, areas)).toEqual([]);
  });
});
