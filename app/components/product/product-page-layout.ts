/**
 * Shared layout classes for the product page and its loading skeleton (US-079).
 * The image area takes all remaining width; the purchase panel is 340px from
 * lg and 400px from xl, with tighter side padding on desktop.
 */
export const PRODUCT_PAGE_CONTAINER =
  'mx-auto max-w-[1600px] px-[4vw] lg:px-[2.5vw]';

export const PRODUCT_PAGE_GRID =
  'grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_400px] xl:gap-10';

/**
 * Outlined secondary action (Personalize, Try on, Add to fitting room): a real
 * button, clearly below Add to bag (no fill, thinner border, sentence case).
 */
export const PRODUCT_SECONDARY_ACTION =
  'flex min-h-[48px] w-full min-w-0 items-center justify-center gap-2 rounded-[4px] border border-ink/55 bg-paper/50 px-3 text-center text-sm text-ink transition-colors hover:border-ink hover:bg-paper';
