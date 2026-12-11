/**
 * Shared layout classes for the product page and its loading skeleton (US-079).
 * The image area takes all remaining width; the purchase panel is 340px from
 * lg and 400px from xl, with tighter side padding on desktop.
 */
export const PRODUCT_PAGE_CONTAINER = 'mx-auto max-w-[1600px] px-[4vw] lg:px-[2.5vw]';

export const PRODUCT_PAGE_GRID =
  'grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_400px] xl:gap-10';
