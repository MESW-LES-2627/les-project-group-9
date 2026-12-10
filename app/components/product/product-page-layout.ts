/** Shared layout classes for the product page and its loading skeleton. */
export const PRODUCT_PAGE_CONTAINER = 'mx-auto max-w-[1280px] px-[4vw]';

export const PRODUCT_PAGE_GRID =
  'grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-14';

/**
 * Where the story layout pins the purchase panel (US-079): wide enough for two
 * columns and tall enough for the whole panel. Must match `@custom-variant
 * rail-pinned` in app/styles/tailwind.css. Elsewhere the phone bar is used.
 */
export const RAIL_PINNED_MEDIA = '(min-width: 64rem) and (min-height: 45rem)';

/** Standard page: the purchase panel is sticky on every desktop window (unchanged). */
export const PRODUCT_RAIL_STANDARD = 'lg:sticky lg:top-24 lg:self-start';

/**
 * Story layout (US-079): gallery, panel and story are grid siblings in that
 * order, so phones read gallery → purchase → story. On desktop the panel spans
 * both rows beside the gallery and the story, and is pinned only where it fits.
 */
export const PRODUCT_RAIL_STORY =
  'lg:col-start-2 lg:row-span-2 lg:row-start-1 rail-pinned:sticky rail-pinned:top-24 rail-pinned:self-start';

export const PRODUCT_STORY_PLACEMENT = 'lg:col-start-1 lg:row-start-2';
