import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {Icon} from '~/components/shared/Icon';
import {useTranslation} from '~/lib/i18n';
import {MEDIA, mediaMatches} from '~/lib/media-query';

const DRAG_THRESHOLD_PX = 6;
const EDGE_ZONE_PX = 72;
const AUTO_SCROLL_STEP_PX = 6;

type Props = {
  children: ReactNode;
  /** Accessible name for the horizontal browsing region. */
  label: string;
  className?: string;
  railClassName?: string;
};

/**
 * Native horizontal scroll-snap rail (US-080). Touch swipes, trackpad
 * horizontal gestures, mouse wheel over the rail and mouse dragging all move
 * it sideways without trapping vertical page scrolling (the wheel is only
 * captured while the rail can still move in that direction). Previous/next
 * buttons remain as a keyboard and precision fallback.
 */
export function ScrollRail({
  children,
  label,
  className = '',
  railClassName = '',
}: Props) {
  const t = useTranslation();
  const railId = useId();
  const railRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startLeft: number;
    moved: boolean;
  } | null>(null);
  const autoScrollRef = useRef<{direction: -1 | 1; frame: number} | null>(
    null,
  );
  const suppressClick = useRef(false);
  const [canPrevious, setCanPrevious] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const update = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    const max = rail.scrollWidth - rail.clientWidth;
    setCanPrevious(rail.scrollLeft > 4);
    setCanNext(rail.scrollLeft < max - 4);
  }, []);

  const stopAutoScroll = useCallback(() => {
    const current = autoScrollRef.current;
    if (!current) return;
    window.cancelAnimationFrame(current.frame);
    autoScrollRef.current = null;
    const rail = railRef.current;
    if (rail) delete rail.dataset.autoScrolling;
  }, []);

  useEffect(() => {
    update();
    window.addEventListener('resize', update);
    const rail = railRef.current;
    if (!rail) return () => window.removeEventListener('resize', update);

    const onWheel = (event: WheelEvent) => {
      if (
        event.ctrlKey ||
        Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
        event.deltaY === 0
      ) {
        return;
      }
      const max = rail.scrollWidth - rail.clientWidth;
      if (max <= 0) return;

      const goingForward = event.deltaY > 0;
      const canMove = goingForward
        ? rail.scrollLeft < max - 1
        : rail.scrollLeft > 1;
      // At either end the wheel is left to scroll the page, never trapped.
      if (!canMove) return;

      stopAutoScroll();
      event.preventDefault();
      rail.scrollLeft = Math.max(
        0,
        Math.min(max, rail.scrollLeft + event.deltaY),
      );
      update();
    };

    rail.addEventListener('wheel', onWheel, {passive: false});
    return () => {
      window.removeEventListener('resize', update);
      rail.removeEventListener('wheel', onWheel);
      stopAutoScroll();
    };
  }, [stopAutoScroll, update]);

  const startAutoScroll = (direction: -1 | 1) => {
    if (mediaMatches(MEDIA.reducedMotion)) {
      stopAutoScroll();
      return;
    }
    if (autoScrollRef.current?.direction === direction) return;
    stopAutoScroll();

    const rail = railRef.current;
    if (!rail) return;
    // Small continuous steps would be pulled back to the nearest snap point on
    // every frame, so snap is suspended while hover-scrolling and restored on
    // stop (the browser then settles on a card).
    rail.dataset.autoScrolling = 'true';
    const state: {direction: -1 | 1; frame: number} = {direction, frame: 0};
    const step = () => {
      const current = railRef.current;
      if (!current || autoScrollRef.current !== state) return;
      const max = current.scrollWidth - current.clientWidth;
      const atEnd =
        max <= 0 ||
        (direction > 0 ? current.scrollLeft >= max - 1 : current.scrollLeft <= 1);
      if (atEnd) {
        autoScrollRef.current = null;
        delete current.dataset.autoScrolling;
        update();
        return;
      }
      current.scrollLeft = Math.max(
        0,
        Math.min(max, current.scrollLeft + direction * AUTO_SCROLL_STEP_PX),
      );
      update();
      state.frame = window.requestAnimationFrame(step);
    };
    autoScrollRef.current = state;
    state.frame = window.requestAnimationFrame(step);
  };

  const scrollByPage = (direction: -1 | 1) => {
    const rail = railRef.current;
    if (!rail) return;
    const amount = Math.max(rail.clientWidth * 0.8, 240);
    rail.scrollBy({
      left: direction * amount,
      behavior: mediaMatches(MEDIA.reducedMotion) ? 'auto' : 'smooth',
    });
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    // Any new press starts clean, so a drag that ended without a click never
    // swallows the next tap.
    suppressClick.current = false;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    stopAutoScroll();
    const rail = railRef.current;
    if (!rail) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startLeft: rail.scrollLeft,
      moved: false,
    };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rail = railRef.current;
    if (!rail) return;
    const state = dragRef.current;

    if (!state) {
      if (event.pointerType !== 'mouse') return;
      const rect = event.currentTarget.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const zone = Math.min(EDGE_ZONE_PX, rect.width * 0.18);
      if (zone > 0 && x <= zone) {
        startAutoScroll(-1);
      } else if (zone > 0 && x >= rect.width - zone) {
        startAutoScroll(1);
      } else {
        stopAutoScroll();
      }
      return;
    }

    if (state.pointerId !== event.pointerId) return;

    const delta = event.clientX - state.startX;
    if (!state.moved) {
      if (Math.abs(delta) < DRAG_THRESHOLD_PX) return;
      state.moved = true;
      suppressClick.current = true;
      rail.dataset.dragging = 'true';
      rail.setPointerCapture?.(event.pointerId);
    }

    event.preventDefault();
    rail.scrollLeft = state.startLeft - delta;
    update();
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    const rail = railRef.current;
    if (!state || !rail || state.pointerId !== event.pointerId) return;
    dragRef.current = null;
    delete rail.dataset.dragging;
    if (rail.hasPointerCapture?.(event.pointerId)) {
      rail.releasePointerCapture?.(event.pointerId);
    }
  };

  const onClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!suppressClick.current) return;
    suppressClick.current = false;
    // A keyboard or assistive-technology click has no press (detail 0): it is
    // never the click that ends a drag.
    if (event.detail === 0) return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div className={className}>
      <div
        id={railId}
        ref={railRef}
        role="group"
        aria-label={label}
        onScroll={update}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={() => {
          stopAutoScroll();
          if (dragRef.current && !dragRef.current.moved) {
            dragRef.current = null;
          }
        }}
        onClickCapture={onClickCapture}
        onDragStart={(event) => event.preventDefault()}
        className={`flex cursor-grab snap-x snap-mandatory gap-4 select-none overflow-x-auto pb-3 [scrollbar-width:none] data-[auto-scrolling=true]:snap-none data-[dragging=true]:cursor-grabbing [&::-webkit-scrollbar]:hidden ${railClassName}`}
      >
        {children}
      </div>

      <div className="mt-4 flex items-center justify-end gap-2">
        <button
          type="button"
          aria-controls={railId}
          aria-label={t('home.scrollPrevious')}
          disabled={!canPrevious}
          onClick={() => scrollByPage(-1)}
          className="grid h-[44px] w-[44px] place-items-center border border-line bg-paper text-ink transition-colors hover:bg-secondary/50 disabled:cursor-default disabled:opacity-35"
        >
          <Icon name="chevronLeft" className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-controls={railId}
          aria-label={t('home.scrollNext')}
          disabled={!canNext}
          onClick={() => scrollByPage(1)}
          className="grid h-[44px] w-[44px] place-items-center border border-line bg-paper text-ink transition-colors hover:bg-secondary/50 disabled:cursor-default disabled:opacity-35"
        >
          <Icon name="chevronRight" className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
