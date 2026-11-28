/**
 * Local Journal articles (`content/blog/journal/*.json`, US-044): the source
 * format and its validation. Pure functions used by the blog scripts in
 * `scripts/` and their tests. Imports carry `.ts` extensions because Node loads
 * these files with type stripping.
 */
import {
  FIGURE_RATIOS,
  listHtmlElements,
  type FigureRatio,
} from '../safe-html.ts';

/** Layouts an image slot can use. `hero` is the featured image; `content` is the text-width default. */
export const SLOT_LAYOUTS = ['hero', 'content', 'wide', 'inline', 'half', 'pair'] as const;
export type SlotLayout = (typeof SLOT_LAYOUTS)[number];

/** The featured image slot. Shown at 16:9 on cards and the article page. */
export const HERO_SLOT_ID = 'hero';
const HERO_RATIO: FigureRatio = '16:9';
const BODY_SLOT_ID = /^\d{2}$/;

/** One image of an article: the featured image or a figure in the body. */
export type ImageSlot = {
  /** `hero`, or a two-digit id (`01`, `02`…) used once in the body. */
  id: string;
  layout: SlotLayout;
  ratio: FigureRatio;
  /** Type of image and subject, for the person who creates it. */
  subject: string;
  alt: string;
  /** Visible caption under a body image, or null. */
  caption: string | null;
  /** Ready-to-use prompt for an image model; never sent to Shopify. */
  prompt: string;
};

export type ArticleDraft = {
  handle: string;
  status: 'draft';
  title: string;
  excerpt: string;
  author: string;
  tags: string[];
  seo_title: string;
  seo_description: string;
  /** Article HTML with slot markers: `<figure data-image-slot="01"></figure>`. */
  body_html: string;
  image_slots: ImageSlot[];
  /** Notes for the reviewer; never sent to Shopify. */
  review_notes: string[];
};

/** The tag vocabulary, so the Journal stays consistent. */
export const ARTICLE_TAGS = ['Guides', 'Style', 'Care', 'History', 'Brand'] as const;

/** Elements a draft body may use. Attributes are limited further by `bodyProblems`. */
export const DRAFT_BODY_TAGS = [
  'p', 'h2', 'h3', 'ul', 'ol', 'li', 'strong', 'em', 'blockquote', 'hr', 'a', 'figure',
] as const;

/**
 * Site paths an article may link to. Only routes that exist in `app/routes/`;
 * language is a cookie, so paths carry no locale prefix.
 */
export const ARTICLE_LINK_PATHS = [
  '/collections',
  '/collections/all',
  '/fitting-room',
  '/favorites',
  '/account/profile',
  '/blogs/journal',
] as const;

export const SEO_TITLE_MAX = 70;
export const SEO_DESCRIPTION_MAX = 160;
/** The storefront appends this to every page title, so SEO titles must not. */
export const TITLE_SUFFIX = ' | Jeweliette';

const HANDLE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SHOP_DOMAIN = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;
const PROMPT_REQUIREMENTS = ['no text', 'no logos', 'no watermark'];

const SLOT_MARKER = /<figure data-image-slot="([^"]*)"><\/figure>/g;
const PAIR_MARKER = /<figure data-layout="pair">\s*<figure data-image-slot="([^"]*)"><\/figure>\s*<figure data-image-slot="([^"]*)"><\/figure>\s*<\/figure>/g;

export type DraftValidation =
  | {ok: true; draft: ArticleDraft}
  | {ok: false; errors: string[]};

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** Where each body slot marker sits: standalone or as one of a pair. */
export function bodySlotMarkers(body: string): {standalone: string[]; paired: string[]} {
  const paired: string[] = [];
  const withoutPairs = body.replace(PAIR_MARKER, (_match, first: string, second: string) => {
    paired.push(first, second);
    return '';
  });
  const standalone = [...withoutPairs.matchAll(SLOT_MARKER)].map((match) => match[1]);
  return {standalone, paired};
}

function bodyProblems(body: string): string[] {
  const problems: string[] = [];
  const allowed: readonly string[] = DRAFT_BODY_TAGS;
  const links: readonly string[] = ARTICLE_LINK_PATHS;
  for (const {tag, attrs} of listHtmlElements(body)) {
    const names = Object.keys(attrs);
    if (!allowed.includes(tag)) {
      problems.push(`body_html uses an element outside the allow list: ${tag}`);
    } else if (tag === 'a') {
      if (names.length !== 1 || !links.includes(attrs.href ?? '')) {
        problems.push(`body_html links only to known site paths with href alone (${attrs.href ?? 'no href'})`);
      }
    } else if (tag === 'blockquote') {
      if (names.length > 0 && !(names.length === 1 && attrs['data-variant'] === 'pull')) {
        problems.push('body_html: blockquote takes no attribute or data-variant="pull"');
      }
    } else if (tag === 'figure') {
      const isMarker = names.length === 1 && (names[0] === 'data-image-slot' || attrs['data-layout'] === 'pair');
      if (!isMarker) problems.push('body_html: figure must be a slot marker or a pair');
    } else if (names.length > 0) {
      problems.push(`body_html: ${tag} must not have attributes`);
    }
  }
  return problems;
}

function slotProblems(raw: unknown, index: number): string[] {
  const label = `image_slots[${index}]`;
  if (typeof raw !== 'object' || raw === null) return [`${label} must be an object`];
  const slot = raw as Record<string, unknown>;
  const problems: string[] = [];
  const isHero = slot.id === HERO_SLOT_ID;
  if (!isText(slot.id) || !(isHero || BODY_SLOT_ID.test(slot.id))) {
    problems.push(`${label}.id must be "hero" or two digits`);
  }
  const layouts: readonly unknown[] = SLOT_LAYOUTS;
  if (!layouts.includes(slot.layout) || isHero !== (slot.layout === 'hero')) {
    problems.push(`${label}.layout must be one of ${SLOT_LAYOUTS.join(', ')} ("hero" only for the hero slot)`);
  }
  const ratios: readonly unknown[] = FIGURE_RATIOS;
  if (!ratios.includes(slot.ratio) || (isHero && slot.ratio !== HERO_RATIO)) {
    problems.push(`${label}.ratio must be one of ${FIGURE_RATIOS.join(', ')} (${HERO_RATIO} for the hero)`);
  }
  for (const field of ['subject', 'alt', 'prompt']) {
    if (!isText(slot[field])) problems.push(`${label}.${field} is required`);
  }
  if (slot.caption !== null && !isText(slot.caption)) {
    problems.push(`${label}.caption must be text or null`);
  }
  if (isHero && slot.caption !== null) problems.push(`${label}.caption must be null for the hero`);
  if (isText(slot.prompt)) {
    const prompt = slot.prompt.toLowerCase();
    for (const required of PROMPT_REQUIREMENTS) {
      if (!prompt.includes(required)) problems.push(`${label}.prompt must say "${required}"`);
    }
    if (typeof slot.ratio === 'string' && !prompt.includes(slot.ratio)) {
      problems.push(`${label}.prompt must state the ${slot.ratio} aspect ratio`);
    }
  }
  return problems;
}

/** Checks that every body slot has a marker in the right place, and the reverse. */
function slotPlacementProblems(body: string, slots: ImageSlot[]): string[] {
  const problems: string[] = [];
  const {standalone, paired} = bodySlotMarkers(body);
  const used = [...standalone, ...paired];
  const ids = slots.map((slot) => slot.id);
  if (ids.filter((id) => id === HERO_SLOT_ID).length !== 1) {
    problems.push('image_slots needs exactly one "hero" slot');
  }
  for (const id of new Set(ids)) {
    if (ids.filter((other) => other === id).length > 1) problems.push(`image slot id used twice: ${id}`);
  }
  for (const id of used) {
    if (used.filter((other) => other === id).length > 1) problems.push(`slot marker used twice: ${id}`);
    if (!ids.includes(id) || id === HERO_SLOT_ID) problems.push(`slot marker without a body slot: ${id}`);
  }
  for (const slot of slots) {
    if (slot.id === HERO_SLOT_ID) continue;
    if (!used.includes(slot.id)) problems.push(`slot ${slot.id} has no marker in body_html`);
    const inPair = paired.includes(slot.id);
    if (used.includes(slot.id) && inPair !== (slot.layout === 'pair')) {
      problems.push(`slot ${slot.id}: "pair" slots, and only they, go inside a pair figure`);
    }
  }
  return problems;
}

/** Checks one parsed JSON draft. Error messages name fields, never long values. */
export function validateDraft(raw: unknown): DraftValidation {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return {ok: false, errors: ['draft must be a JSON object']};
  }
  const draft = raw as Record<string, unknown>;
  const errors: string[] = [];

  if (!isText(draft.handle) || !HANDLE.test(draft.handle)) {
    errors.push('handle must be lower-case words separated by hyphens');
  }
  if (draft.status !== 'draft') errors.push('status must be "draft"');
  for (const field of ['title', 'excerpt', 'author']) {
    if (!isText(draft[field])) errors.push(`${field} is required`);
  }
  if (!isText(draft.seo_title) || draft.seo_title.length > SEO_TITLE_MAX) {
    errors.push(`seo_title is required (at most ${SEO_TITLE_MAX} characters)`);
  } else if (draft.seo_title.toLowerCase().includes(TITLE_SUFFIX.trim().toLowerCase())) {
    errors.push(`seo_title must not contain "${TITLE_SUFFIX.trim()}": the storefront adds it`);
  }
  if (!isText(draft.seo_description) || draft.seo_description.length > SEO_DESCRIPTION_MAX) {
    errors.push(`seo_description is required (at most ${SEO_DESCRIPTION_MAX} characters)`);
  }
  const vocabulary: readonly unknown[] = ARTICLE_TAGS;
  if (
    !Array.isArray(draft.tags) ||
    draft.tags.length === 0 ||
    !draft.tags.every((tag) => vocabulary.includes(tag)) ||
    new Set(draft.tags).size !== draft.tags.length
  ) {
    errors.push(`tags must be a non-empty list of distinct values from: ${ARTICLE_TAGS.join(', ')}`);
  }
  if (!Array.isArray(draft.review_notes) || !draft.review_notes.every(isText)) {
    errors.push('review_notes must be a list of text');
  }
  const slotsValid = Array.isArray(draft.image_slots);
  if (!slotsValid) {
    errors.push('image_slots must be a list');
  } else {
    (draft.image_slots as unknown[]).forEach((slot, index) => errors.push(...slotProblems(slot, index)));
  }
  if (!isText(draft.body_html)) {
    errors.push('body_html is required');
  } else {
    errors.push(...bodyProblems(draft.body_html));
    if (slotsValid && errors.length === 0) {
      errors.push(...slotPlacementProblems(draft.body_html, draft.image_slots as ImageSlot[]));
    }
  }

  return errors.length > 0 ? {ok: false, errors} : {ok: true, draft: raw as ArticleDraft};
}

/** Handles used by more than one draft. */
export function duplicateHandles(drafts: ArticleDraft[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const {handle} of drafts) {
    if (seen.has(handle)) duplicates.add(handle);
    seen.add(handle);
  }
  return [...duplicates];
}

/** Accepts only a bare `*.myshopify.com` domain (no scheme, path or mock.shop). */
export function isShopDomain(value: string | undefined): value is string {
  return typeof value === 'string' && SHOP_DOMAIN.test(value);
}

export type CliOptions = {write: boolean};

/** `--write` enables mutations; `--dry-run` (the default) is accepted explicitly. */
export function parseCliArgs(
  argv: string[],
): {ok: true; options: CliOptions} | {ok: false; error: string} {
  let write = false;
  for (const arg of argv) {
    if (arg === '--write') write = true;
    else if (arg !== '--dry-run') return {ok: false, error: `unknown argument: ${arg}`};
  }
  if (write && argv.includes('--dry-run')) {
    return {ok: false, error: '--write and --dry-run cannot be combined'};
  }
  return {ok: true, options: {write}};
}

/** The local file name stem of a slot's image: `<handle>--<slot id>`. */
export function slotStem(handle: string, slotId: string): string {
  return `${handle}--${slotId}`;
}
