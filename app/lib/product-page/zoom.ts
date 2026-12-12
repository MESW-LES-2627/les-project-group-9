/** Zoom bounds of the zoom view (1 = the image fits the view). */
export const ZOOM_MIN = 1;
export const ZOOM_MAX = 4;
/** One press of +/- or of a zoom button. */
export const ZOOM_STEP = 0.5;

/** Clamps a zoom level to the bounds, on quarter steps (pinch gives any value). */
export function clampZoom(scale: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(scale * 4) / 4));
}

/** The image index after moving by `direction`, wrapping around at both ends. */
export function stepImage(
  index: number,
  direction: 1 | -1,
  total: number,
): number {
  if (total < 1) return 0;
  return (index + direction + total) % total;
}

export type ZoomKeyAction =
  {type: 'zoom'; scale: number} | {type: 'image'; direction: 1 | -1} | null;

/**
 * What a key does in the zoom view: + / = and - change the zoom, 0 resets it,
 * Left/Right change image only while the image fits (when zoomed in, the arrow
 * keys scroll the image natively). Any other key is left to the browser.
 */
export function zoomKeyAction(key: string, scale: number): ZoomKeyAction {
  if (key === '+' || key === '=')
    return {type: 'zoom', scale: clampZoom(scale + ZOOM_STEP)};
  if (key === '-') return {type: 'zoom', scale: clampZoom(scale - ZOOM_STEP)};
  if (key === '0') return {type: 'zoom', scale: ZOOM_MIN};
  if (scale === ZOOM_MIN && key === 'ArrowRight')
    return {type: 'image', direction: 1};
  if (scale === ZOOM_MIN && key === 'ArrowLeft')
    return {type: 'image', direction: -1};
  return null;
}
