/**
 * US-079 product story: reads a product's editorial sections from Shopify and
 * decides which ones the product page may show. Pure; returns data, no display text.
 *
 * Rules (docs/product-story.md):
 * - only the three known layouts are shown; anything else is dropped;
 * - an image is shown only with its alt text, and an image layout without a
 *   usable image is dropped (a missing asset never leaves an empty frame);
 * - a section limited to variants shows only while one of them is selected,
 *   matched by variant ID; nothing is substituted from another variant;
 * - text is plain text (no HTML) and cut to the approved limits.
 */
import {isColorOption} from '~/lib/options';
import {
  STORY_LAYOUTS,
  STORY_LIMITS,
  STORY_MAX_SECTIONS,
  STORY_SECTION_TYPE,
  type StoryLayout,
} from './model';

type FieldValue = {value?: string | null} | null | undefined;

/** A story section metaobject as the Storefront API returns it (see the fragment below). */
export type StorySectionNode = {
  id?: string | null;
  type?: string | null;
  layout?: FieldValue;
  heading?: FieldValue;
  body?: FieldValue;
  imageAlt?: FieldValue;
  caption?: FieldValue;
  image?: {
    reference?: {
      image?: {
        url?: string | null;
        width?: number | null;
        height?: number | null;
      } | null;
    } | null;
  } | null;
  variants?: {
    references?: {nodes?: Array<{id?: string | null} | null> | null} | null;
  } | null;
};

/** The product's `jeweliette.story_sections` metafield as queried. */
export type StoryMetafield = {
  references?: {nodes?: Array<StorySectionNode | null> | null} | null;
} | null | undefined;

export type StoryImage = {
  url: string;
  width: number | null;
  height: number | null;
  altText: string;
};

/** A section ready to render. Text is Shopify content in the active language. */
export type StorySection = {
  id: string;
  layout: StoryLayout;
  heading: string | null;
  paragraphs: string[];
  image: StoryImage | null;
  caption: string | null;
  /** Empty for a generic section shown with every variant. */
  variantIds: string[];
};

/** Cuts text to `max` characters at a word boundary when one is close enough. */
export function truncateText(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return (space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd();
}

function singleLine(field: FieldValue, max: number): string | null {
  const text = field?.value?.replace(/\s+/g, ' ').trim();
  return text ? truncateText(text, max) : null;
}

function paragraphsOf(field: FieldValue): string[] {
  const text = field?.value?.trim();
  if (!text) return [];
  return truncateText(text, STORY_LIMITS.body)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function isLayout(value: string | null | undefined): value is StoryLayout {
  return (STORY_LAYOUTS as readonly string[]).includes(value ?? '');
}

function imageOf(node: StorySectionNode): StoryImage | null {
  const image = node.image?.reference?.image;
  const altText = singleLine(node.imageAlt, STORY_LIMITS.imageAlt);
  if (!image?.url || !altText) return null;
  return {
    url: image.url,
    width: image.width ?? null,
    height: image.height ?? null,
    altText,
  };
}

/** Parses one section; returns null when it cannot be shown as approved. */
export function parseStorySection(
  node: StorySectionNode | null | undefined,
): StorySection | null {
  if (!node?.id || node.type !== STORY_SECTION_TYPE) return null;
  const layout = node.layout?.value?.trim();
  if (!isLayout(layout)) return null;

  const heading = singleLine(node.heading, STORY_LIMITS.heading);
  const paragraphs = paragraphsOf(node.body);
  const image = layout === 'text' ? null : imageOf(node);

  if (layout === 'text' && !heading && paragraphs.length === 0) return null;
  if (layout !== 'text' && !image) return null;

  const variantIds = (node.variants?.references?.nodes ?? [])
    .map((variant) => variant?.id)
    .filter((id): id is string => Boolean(id));

  return {
    id: node.id,
    layout,
    heading,
    paragraphs,
    image,
    caption: image ? singleLine(node.caption, STORY_LIMITS.caption) : null,
    variantIds: Array.from(new Set(variantIds)),
  };
}

/** Every showable section of the product, in the merchant's order. */
export function parseProductStory(metafield: StoryMetafield): StorySection[] {
  const nodes = metafield?.references?.nodes ?? [];
  const seen = new Set<string>();
  const sections: StorySection[] = [];
  for (const node of nodes) {
    const section = parseStorySection(node);
    // The same entry listed twice is shown once.
    if (!section || seen.has(section.id)) continue;
    seen.add(section.id);
    sections.push(section);
    if (sections.length === STORY_MAX_SECTIONS) break;
  }
  return sections;
}

/** The sections for the selected variant: generic ones plus those assigned to it. */
export function visibleStorySections(
  sections: StorySection[],
  variantId: string | null | undefined,
): StorySection[] {
  return sections.filter(
    (section) =>
      section.variantIds.length === 0 ||
      (variantId ? section.variantIds.includes(variantId) : false),
  );
}

/**
 * True when generic images need the "finish may differ" note: the product
 * offers more than one colour or finish, so a generic image may not show the
 * selected one.
 */
export function storyNeedsFinishNote(
  options: Array<{name: string; optionValues: unknown[]}> | null | undefined,
): boolean {
  return (options ?? []).some(
    (option) => isColorOption(option.name) && option.optionValues.length > 1,
  );
}

/** Storefront fields of a story section, aliased to the `StorySectionNode` shape. */
export const JEWELIETTE_STORY_SECTION_FRAGMENT = `#graphql
  fragment JewelietteStorySection on Metaobject {
    id
    type
    layout: field(key: "layout") { value }
    heading: field(key: "heading") { value }
    body: field(key: "body") { value }
    imageAlt: field(key: "image_alt") { value }
    caption: field(key: "caption") { value }
    image: field(key: "image") {
      reference {
        ... on MediaImage { image { url width height } }
      }
    }
    variants: field(key: "variants") {
      references(first: 50) {
        nodes { ... on ProductVariant { id } }
      }
    }
  }
` as const;
