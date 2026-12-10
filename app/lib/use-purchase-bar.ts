import {useEffect, useState, type RefObject} from 'react';

/** Height of the sticky site header (`h-[66px]` in Header.tsx). */
export const SITE_HEADER_HEIGHT = 66;

/** Space kept between a focused control and the bar, enough for the focus outline. */
const FOCUS_CLEARANCE = 16;

/**
 * Shows the phone purchase bar (US-079) once the main Add to bag button has
 * scrolled up past the sticky header, and hides it when the button comes back.
 *
 * It only observes: it never handles wheel, touch or scroll events and never
 * moves focus. While the bar shows, it reserves space at the page bottom and
 * `scroll-padding-bottom`, and when keyboard focus lands on a control behind
 * the bar it scrolls that control into the clear (dialogs are left alone).
 *
 * `inactiveMedia` is the media query where the bar is not used (the pinned
 * desktop panel); there the hook always returns false.
 */
export function usePurchaseBar({
  enabled,
  target,
  bar,
  inactiveMedia,
}: {
  enabled: boolean;
  target: RefObject<HTMLElement>;
  bar: RefObject<HTMLElement>;
  inactiveMedia: string;
}): boolean {
  const [passed, setPassed] = useState(false);
  const [inactive, setInactive] = useState(false);

  useEffect(() => {
    if (!enabled || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(inactiveMedia);
    const update = () => setInactive(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, [enabled, inactiveMedia]);

  useEffect(() => {
    const element = target.current;
    if (!enabled || !element || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        const top = entry.rootBounds?.top ?? SITE_HEADER_HEIGHT;
        setPassed(
          !entry.isIntersecting && entry.boundingClientRect.bottom <= top,
        );
      },
      {rootMargin: `-${SITE_HEADER_HEIGHT}px 0px 0px 0px`},
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      setPassed(false);
    };
  }, [enabled, target]);

  const visible = enabled && passed && !inactive;

  useEffect(() => {
    const element = bar.current;
    if (!visible || !element) return;

    const root = document.documentElement;
    const height = element.getBoundingClientRect().height;
    const previousPadding = document.body.style.paddingBottom;
    const previousScrollPadding = root.style.scrollPaddingBottom;
    document.body.style.paddingBottom = `${height}px`;
    root.style.scrollPaddingBottom = `${height + FOCUS_CLEARANCE}px`;

    const onFocusIn = (event: FocusEvent) => {
      const focused = event.target;
      if (!(focused instanceof Element) || element.contains(focused)) return;
      if (focused.closest('[role="dialog"], [aria-modal="true"], dialog')) return;
      // After the browser's own focus scrolling, which may already be enough.
      window.requestAnimationFrame(() => {
        const barTop = element.getBoundingClientRect().top;
        const rect = focused.getBoundingClientRect();
        const overlap = rect.bottom + FOCUS_CLEARANCE - barTop;
        if (overlap > 0 && rect.top < window.innerHeight) {
          window.scrollBy({top: overlap});
        }
      });
    };
    document.addEventListener('focusin', onFocusIn);

    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.body.style.paddingBottom = previousPadding;
      root.style.scrollPaddingBottom = previousScrollPadding;
    };
  }, [visible, bar]);

  return visible;
}
