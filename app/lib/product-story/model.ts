/**
 * The US-079 product story data model in Shopify, shared by the storefront and
 * the `story:sync` script. No imports, so the script can load it with Node's
 * type stripping. See docs/product-story.md.
 *
 * - One metaobject definition, `jeweliette_product_story_section`: a reusable
 *   editorial section (text, a wide image, or an image with text).
 * - One product metafield, `jeweliette.story_sections`: the ordered list of
 *   sections shown on that product's page.
 *
 * It is not a page builder: there are three fixed layouts, no styling fields
 * and no HTML.
 */

export const STORY_SECTION_TYPE = 'jeweliette_product_story_section';

export const STORY_METAFIELD_NAMESPACE = 'jeweliette';
export const STORY_METAFIELD_KEY = 'story_sections';

/** Field keys of the story section metaobject. */
export const STORY_FIELD = {
  title: 'title',
  layout: 'layout',
  heading: 'heading',
  body: 'body',
  image: 'image',
  imageAlt: 'image_alt',
  caption: 'caption',
  variants: 'variants',
} as const;

/** The three layouts, in the order the admin lists them. */
export const STORY_LAYOUTS = ['text', 'wide_image', 'image_text'] as const;

export type StoryLayout = (typeof STORY_LAYOUTS)[number];

/** Character limits approved in the design review (also enforced by Shopify). */
export const STORY_LIMITS = {
  heading: 90,
  body: 700,
  imageAlt: 250,
  caption: 160,
} as const;

/** Most sections one product shows (the metafield's list limit). */
export const STORY_MAX_SECTIONS = 8;

/** Most variants of one section the storefront reads (`references(first: 50)` in the fragment). */
export const STORY_MAX_VARIANTS = 50;
