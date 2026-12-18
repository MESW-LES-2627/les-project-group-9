import {useEffect} from 'react';
import {MEDIA, mediaMatches} from '~/lib/media-query';

/**
 * Subtle pointer parallax for the homepage hero (US-080). Purely an
 * enhancement: the hero is complete and visible without it, it is skipped for
 * touch and reduced-motion visitors, and any failure leaves the static hero
 * untouched. It only writes CSS custom properties, never the scroll position.
 */
export function HeroEnhancer() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-hero]');
    if (
      !root ||
      !mediaMatches(MEDIA.finePointer) ||
      mediaMatches(MEDIA.reducedMotion)
    ) {
      return;
    }

    let frame = 0;
    let x = 0;
    let y = 0;

    const apply = () => {
      frame = 0;
      root.style.setProperty('--hero-shift-x', x.toFixed(3));
      root.style.setProperty('--hero-shift-y', y.toFixed(3));
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== 'mouse') return;
      const rect = root.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      x = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      y = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
      root.dataset.heroPointer = 'active';
      if (!frame) frame = window.requestAnimationFrame(apply);
    };

    const onLeave = () => {
      if (frame) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
      root.style.setProperty('--hero-shift-x', '0');
      root.style.setProperty('--hero-shift-y', '0');
      root.dataset.heroPointer = 'idle';
    };

    try {
      root.addEventListener('pointermove', onMove, {passive: true});
      root.addEventListener('pointerleave', onLeave);
      return () => {
        if (frame) window.cancelAnimationFrame(frame);
        root.removeEventListener('pointermove', onMove);
        root.removeEventListener('pointerleave', onLeave);
      };
    } catch {
      return;
    }
  }, []);

  return null;
}
