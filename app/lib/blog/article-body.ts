/**
 * Turns a local Journal draft into the article HTML stored in Shopify (US-044).
 * Each slot marker in `body_html` becomes a full figure: a placeholder while no
 * image is uploaded, or the uploaded Shopify image. The uploaded files come from
 * the image manifest written by `npm run blog:images`.
 */
import {isShopifyCdnUrl, listHtmlElements} from '../safe-html.ts';
import {HERO_SLOT_ID, slotStem, type ArticleDraft, type ImageSlot} from './drafts.ts';

/** An image uploaded to Shopify Files for one slot. */
export type UploadedImage = {
  /** Shopify file name: `<handle>--<slot>-<hash>.<ext>`. */
  filename: string;
  /** First 16 hex characters of the local file's SHA-256. */
  sha256: string;
  fileId: string;
  url: string;
  width: number | null;
  height: number | null;
};

/** `content/blog/journal/images/manifest.json`, keyed by slot stem. */
export type ImageManifest = {version: 1; files: Record<string, UploadedImage>};

export const EMPTY_MANIFEST: ImageManifest = {version: 1, files: {}};

const SLOT_MARKER = /<figure data-image-slot="([^"]*)"><\/figure>/g;

/** Checks a parsed manifest. Every URL must be a Shopify CDN URL. */
export function validateManifest(
  raw: unknown,
): {ok: true; manifest: ImageManifest} | {ok: false; errors: string[]} {
  if (typeof raw !== 'object' || raw === null) return {ok: false, errors: ['manifest must be an object']};
  const {version, files} = raw as {version?: unknown; files?: unknown};
  if (version !== 1 || typeof files !== 'object' || files === null || Array.isArray(files)) {
    return {ok: false, errors: ['manifest must be {"version": 1, "files": {...}}']};
  }
  const errors: string[] = [];
  for (const [stem, entry] of Object.entries(files as Record<string, unknown>)) {
    const image = entry as Partial<UploadedImage> | null;
    const valid =
      image !== null &&
      typeof image.filename === 'string' &&
      typeof image.sha256 === 'string' &&
      typeof image.fileId === 'string' &&
      typeof image.url === 'string' &&
      isShopifyCdnUrl(image.url) &&
      (image.width === null || typeof image.width === 'number') &&
      (image.height === null || typeof image.height === 'number');
    if (!valid) errors.push(`manifest entry ${stem} is incomplete or has a non-Shopify URL`);
  }
  return errors.length > 0 ? {ok: false, errors} : {ok: true, manifest: raw as ImageManifest};
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** The uploaded image of a slot, if any. */
export function uploadedImage(
  manifest: ImageManifest,
  handle: string,
  slotId: string,
): UploadedImage | null {
  return manifest.files[slotStem(handle, slotId)] ?? null;
}

/** One slot as stored in Shopify: a figure with its layout, ratio, image (if uploaded) and caption. */
export function renderSlotFigure(slot: ImageSlot, image: UploadedImage | null): string {
  const attributes = [`data-image-slot="${slot.id}"`];
  if (slot.layout !== 'content' && slot.layout !== 'pair' && slot.layout !== 'hero') {
    attributes.push(`data-layout="${slot.layout}"`);
  }
  attributes.push(`data-ratio="${slot.ratio}"`);
  const img = image
    ? `<img src="${escapeHtml(image.url)}" alt="${escapeHtml(slot.alt)}"${
        image.width ? ` width="${image.width}"` : ''
      }${image.height ? ` height="${image.height}"` : ''}>`
    : '';
  const caption = slot.caption ? `<figcaption>${escapeHtml(slot.caption)}</figcaption>` : '';
  return `<figure ${attributes.join(' ')}>${img}${caption}</figure>`;
}

/** The article body for Shopify: every slot marker expanded. */
export function buildArticleBody(draft: ArticleDraft, manifest: ImageManifest): string {
  return draft.body_html.replace(SLOT_MARKER, (marker, id: string) => {
    const slot = draft.image_slots.find((candidate) => candidate.id === id);
    return slot ? renderSlotFigure(slot, uploadedImage(manifest, draft.handle, id)) : marker;
  });
}

/** The featured image to set on the article, when the hero image is uploaded. */
export function heroImage(
  draft: ArticleDraft,
  manifest: ImageManifest,
): {url: string; altText: string; filename: string} | null {
  const slot = draft.image_slots.find((candidate) => candidate.id === HERO_SLOT_ID);
  const image = uploadedImage(manifest, draft.handle, HERO_SLOT_ID);
  return slot && image ? {url: image.url, altText: slot.alt, filename: image.filename} : null;
}

/** Slots of a draft that have no uploaded image yet. */
export function slotsWithoutImage(draft: ArticleDraft, manifest: ImageManifest): ImageSlot[] {
  return draft.image_slots.filter((slot) => !uploadedImage(manifest, draft.handle, slot.id));
}

/**
 * A readable position for every slot: the featured image, or the body image's
 * number, section heading and side within a pair.
 */
export function slotPositions(draft: ArticleDraft): Map<string, string> {
  const positions = new Map<string, string>([[HERO_SLOT_ID, 'Featured image (article header and blog cards)']]);
  const bodySlots = draft.image_slots.filter((slot) => slot.id !== HERO_SLOT_ID).length;
  let section = '';
  let inHeading = false;
  let pairSide = 0;
  let index = 0;
  // Walk the start tags and heading text in order.
  const parts = draft.body_html.split(/(<\/?(?:h2|h3)>)/);
  for (const part of parts) {
    if (part === '<h2>' || part === '<h3>') {
      inHeading = true;
      section = '';
      continue;
    }
    if (part === '</h2>' || part === '</h3>') {
      inHeading = false;
      continue;
    }
    if (inHeading) {
      section += part.replace(/<[^>]*>/g, '');
      continue;
    }
    for (const {tag, attrs} of listHtmlElements(part)) {
      if (tag !== 'figure') continue;
      if (attrs['data-layout'] === 'pair') {
        pairSide = 1;
        continue;
      }
      const id = attrs['data-image-slot'];
      if (!id) continue;
      index += 1;
      const where = section ? `in the section “${section.trim()}”` : 'before the first heading';
      const side = pairSide === 1 ? ', left of a pair' : pairSide === 2 ? ', right of a pair' : '';
      positions.set(id, `Body image ${index} of ${bodySlots}, ${where}${side}`);
      pairSide = pairSide === 1 ? 2 : 0;
    }
  }
  return positions;
}
