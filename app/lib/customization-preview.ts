/**
 * Data for the personalization preview: the photo shown in the Personalize
 * dialog and where the shopper's engraving is drawn on it. Pure, so the
 * product page, the cart and the tests read it the same way.
 */

/** A Shopify image (`MediaImage.image`) as the preview needs it. */
export type PreviewImage = {
  url: string;
  altText?: string | null;
  width?: number | null;
  height?: number | null;
};

/**
 * Where the engraving sits on the preview photo, as fractions of the image
 * (0 to 1): `x`/`y` are the centre of the plate, `width`/`height` its size, and
 * `rotate` the plate's angle in degrees (negative tilts up to the right).
 */
export type EngravingArea = {
  x: number;
  y: number;
  width: number;
  height: number;
  rotate: number;
};

/** Text position on the image in image pixels, ready for an SVG `<text>`. */
export type EngravingTextLayout = {
  x: number;
  y: number;
  fontSize: number;
  rotate: number;
};

const MAX_ROTATION = 90;
/** Rough width of a display-font character relative to its size. */
const CHARACTER_WIDTH_RATIO = 0.6;
/** Share of the plate height the letters may use. */
const LINE_HEIGHT_RATIO = 0.7;

/** Returns the image when it has a URL, otherwise null. */
export function toPreviewImage(
  image?: Partial<PreviewImage> | null,
): PreviewImage | null {
  if (!image?.url) return null;
  return {
    url: image.url,
    altText: image.altText ?? null,
    width: image.width ?? null,
    height: image.height ?? null,
  };
}

function isFraction(value: unknown, {allowZero}: {allowZero: boolean}) {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    (allowZero ? value >= 0 : value > 0) &&
    value <= 1
  );
}

/**
 * Parses the `custom.engraving_area` JSON metafield, e.g.
 * `{"x":0.61,"y":0.65,"width":0.36,"height":0.08,"rotate":-8}`.
 * Returns null for anything malformed, so a bad value hides the overlay
 * instead of drawing the text in the wrong place.
 */
export function parseEngravingArea(value?: string | null): EngravingArea | null {
  if (!value) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;

  const {x, y, width, height, rotate = 0} = parsed as Record<string, unknown>;
  if (
    !isFraction(x, {allowZero: true}) ||
    !isFraction(y, {allowZero: true}) ||
    !isFraction(width, {allowZero: false}) ||
    !isFraction(height, {allowZero: false})
  ) {
    return null;
  }
  if (
    typeof rotate !== 'number' ||
    !Number.isFinite(rotate) ||
    Math.abs(rotate) > MAX_ROTATION
  ) {
    return null;
  }

  return {
    x: x as number,
    y: y as number,
    width: width as number,
    height: height as number,
    rotate,
  };
}

/**
 * Centres the text on the plate and picks a font size that fits both its
 * height and, for longer text, its width. Returns null without text or when
 * the image size is unknown.
 */
export function engravingTextLayout(
  area: EngravingArea,
  image: {width?: number | null; height?: number | null},
  text: string,
): EngravingTextLayout | null {
  const {width, height} = image;
  const characters = [...text].length;
  if (!width || !height || characters === 0) return null;

  const plateWidth = area.width * width;
  const plateHeight = area.height * height;
  const fontSize = Math.min(
    plateHeight * LINE_HEIGHT_RATIO,
    plateWidth / (characters * CHARACTER_WIDTH_RATIO),
  );

  return {
    x: area.x * width,
    y: area.y * height,
    fontSize,
    rotate: area.rotate,
  };
}
