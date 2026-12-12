/**
 * Whether a CSS media query matches right now. False where `matchMedia` is
 * unavailable (old browsers, tests), so callers fall back to the plain path.
 */
export function mediaMatches(query: string): boolean {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function'
    ? window.matchMedia(query).matches
    : false;
}

/** The queries the product page relies on (US-079). */
export const MEDIA = {
  desktop: '(min-width: 1024px)',
  reducedMotion: '(prefers-reduced-motion: reduce)',
  finePointer: '(hover: hover) and (pointer: fine)',
} as const;
