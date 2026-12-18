import type {Locator, Page} from '@playwright/test';

/**
 * Waits until the page and the purchase panel stop scrolling. The site uses
 * smooth scrolling, so focus and anchor scrolls take a moment to settle;
 * checks of what is visible must wait for it.
 */
export async function waitForScrollToSettle(page: Page) {
  await page.evaluate(async () => {
    let last = -1;
    let stable = 0;
    while (stable < 4) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const panel = document.querySelector('[data-purchase-panel]');
      const position = window.scrollY + (panel?.scrollTop ?? 0);
      stable = position === last ? stable + 1 : 0;
      last = position;
    }
  });
}

/**
 * Waits until an element stops scrolling sideways (scroll snap may still be
 * settling) and returns its final `scrollLeft`.
 */
export async function horizontalScrollWhenSettled(element: Locator): Promise<number> {
  return element.evaluate(async (node) => {
    let last = -1;
    let stable = 0;
    while (stable < 6) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      stable = node.scrollLeft === last ? stable + 1 : 0;
      last = node.scrollLeft;
    }
    return last;
  });
}
