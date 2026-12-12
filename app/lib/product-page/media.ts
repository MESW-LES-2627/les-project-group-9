import type {CatalogImage} from '~/lib/jeweliette-catalog';

/** One entry of the product gallery: a photo or the 3D model. */
export type MediaItem =
  | {kind: 'image'; key: string; image: CatalogImage}
  | {kind: 'model'; key: 'model'};

/** A gallery cell: the item, its column span (2 = full row) and its width/height ratio. */
export type GalleryCell = {item: MediaItem; span: 1 | 2; ratio: number};

/** Stable identity of an image: its id, or its URL without the query string. */
export function imageKey(image: Pick<CatalogImage, 'id' | 'url'>): string {
  return image.id ?? image.url.split('?')[0];
}

/**
 * All product images with the selected variant's image first, never repeated.
 * A variant image that is not among the product images still leads.
 */
export function orderImages(
  images: CatalogImage[],
  selected?: CatalogImage | null,
): CatalogImage[] {
  const selectedKey = selected ? imageKey(selected) : null;
  const seen = new Set<string>();
  const lead: CatalogImage[] = [];
  const rest: CatalogImage[] = [];
  for (const image of images) {
    const key = imageKey(image);
    if (seen.has(key)) continue;
    seen.add(key);
    (key === selectedKey ? lead : rest).push(image);
  }
  if (!lead.length && selected) lead.push(selected);
  return [...lead, ...rest];
}

/** The gallery sequence: the images, with the 3D model second (after the lead image). */
export function mediaSequence(
  images: CatalogImage[],
  hasModel: boolean,
): MediaItem[] {
  const items: MediaItem[] = images.map((image) => ({
    kind: 'image',
    key: imageKey(image),
    image,
  }));
  if (hasModel)
    items.splice(Math.min(1, items.length), 0, {kind: 'model', key: 'model'});
  return items;
}

function ratioOf(item: MediaItem): number {
  if (item.kind === 'model' || !item.image.width || !item.image.height)
    return 1;
  return item.image.width / item.image.height;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/** Full-row cells keep their own proportions within these bounds (width/height). */
export const FULL_ROW_RATIO = {min: 0.85, max: 1.25} as const;
/** Both cells of a pair share the mean of their ratios within these bounds. */
export const PAIR_RATIO = {min: 0.75, max: 1} as const;

/**
 * The editorial layout (desktop): the first item spans the row, the rest go in
 * pairs, and an odd last item spans the row, so a cell is never empty. Ratios
 * come from the images, so close-ups are barely cropped and pairs line up.
 */
export function galleryCells(items: MediaItem[]): GalleryCell[] {
  if (!items.length) return [];
  const full = (item: MediaItem): GalleryCell => ({
    item,
    span: 2,
    ratio: clamp(ratioOf(item), FULL_ROW_RATIO.min, FULL_ROW_RATIO.max),
  });
  const cells = [full(items[0])];
  const rest = items.slice(1);
  for (let index = 0; index < rest.length; index += 2) {
    const [first, second] = rest.slice(index, index + 2);
    if (!second) {
      cells.push(full(first));
      continue;
    }
    const ratio = clamp(
      (ratioOf(first) + ratioOf(second)) / 2,
      PAIR_RATIO.min,
      PAIR_RATIO.max,
    );
    cells.push({item: first, span: 1, ratio}, {item: second, span: 1, ratio});
  }
  return cells;
}

/** Share of the gallery reached once the item at `active` is in view (0-1). */
export function railProgress(active: number, total: number): number {
  if (total <= 1) return 1;
  return clamp((active + 1) / total, 0, 1);
}

/**
 * A Shopify CDN rendition of `url` at `width` pixels; with `square`, a centred
 * square crop. URLs that cannot be parsed are returned unchanged.
 */
export function cdnImageUrl(
  url: string,
  width: number,
  square = false,
): string {
  try {
    const parsed = new URL(url);
    parsed.searchParams.set('width', String(Math.round(width)));
    if (square) {
      parsed.searchParams.set('height', String(Math.round(width)));
      parsed.searchParams.set('crop', 'center');
    }
    return parsed.toString();
  } catch {
    return url;
  }
}
