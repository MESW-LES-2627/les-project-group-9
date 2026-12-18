import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {Link} from 'react-router';
import {Image} from '@shopify/hydrogen';
import type {CatalogProduct} from '~/lib/jeweliette-catalog';
import {Icon} from '~/components/shared/Icon';
import {Money} from '~/components/shared/Money';
import {useTranslation} from '~/lib/i18n';

const AUTOPLAY_INTERVAL_MS = 5000;
const PROGRESS_TICK_MS = 50;
const SWIPE_MIN_PX = 44;

type Props = {
  products: CatalogProduct[];
  className?: string;
};

/**
 * Home hero slideshow of the store's best-selling products. Autoplays while
 * nothing inside it is hovered or focused and the visitor has not paused it;
 * every slide links to its product page. Supports touch swipes, arrow keys on
 * its controls, reduced motion and a visible pause/play control (US-080).
 */
export function ProductSlideshow({products, className = ''}: Props) {
  const t = useTranslation();
  const [activeIndex, setActiveIndex] = useState(0);
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [forcePlay, setForcePlay] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const progressRef = useRef(0);
  const activeFillRef = useRef<HTMLSpanElement>(null);
  const pointerStart = useRef<{x: number; y: number; id: number} | null>(null);
  const swiped = useRef(false);

  const count = products.length;

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;

    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(query.matches);

    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  const resetProgress = () => {
    progressRef.current = 0;
    if (activeFillRef.current) {
      activeFillRef.current.style.width = '0%';
    }
  };

  useEffect(() => {
    resetProgress();
  }, [activeIndex]);

  useEffect(() => {
    if (!reducedMotion) return;
    resetProgress();
  }, [reducedMotion]);

  useEffect(() => {
    const interactionPaused = (focused || hovered) && !forcePlay;
    if (
      userPaused ||
      interactionPaused ||
      reducedMotion ||
      count < 1
    ) {
      return;
    }

    const step = PROGRESS_TICK_MS / AUTOPLAY_INTERVAL_MS;
    const interval = window.setInterval(() => {
      if (document.hidden) return;

      const next = progressRef.current + step;
      if (next >= 1) {
        resetProgress();
        setActiveIndex((current) => (current + 1) % count);
        return;
      }

      progressRef.current = next;
      if (activeFillRef.current) {
        activeFillRef.current.style.width = `${next * 100}%`;
      }
    }, PROGRESS_TICK_MS);

    return () => window.clearInterval(interval);
  }, [count, focused, forcePlay, hovered, reducedMotion, userPaused]);

  useEffect(() => {
    if (count && activeIndex >= count) setActiveIndex(0);
  }, [activeIndex, count]);

  if (!count) return null;

  const active = products[activeIndex] ?? products[0];
  const image = active.featuredImage ?? active.images?.nodes[0] ?? null;

  const move = (direction: number) => {
    resetProgress();
    setActiveIndex((current) => (current + direction + count) % count);
  };

  const goTo = (index: number) => {
    resetProgress();
    setActiveIndex(index);
  };

  const togglePaused = () => {
    if (userPaused) {
      setUserPaused(false);
      setForcePlay(true);
    } else {
      setUserPaused(true);
      setForcePlay(false);
    }
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    swiped.current = false;
    if (
      count < 2 ||
      (event.pointerType !== 'touch' && event.pointerType !== 'pen') ||
      (event.target instanceof Element && event.target.closest('button'))
    ) {
      return;
    }
    pointerStart.current = {
      x: event.clientX,
      y: event.clientY,
      id: event.pointerId,
    };
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (!start || start.id !== event.pointerId) return;

    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy)) return;

    swiped.current = true;
    move(dx < 0 ? 1 : -1);
  };

  const handleClickCapture = (event: ReactMouseEvent<HTMLElement>) => {
    if (!swiped.current) return;
    swiped.current = false;
    // Browsers often fire no click after a swipe, so the flag can outlive it.
    // A keyboard or assistive-technology click (detail 0) is never blocked.
    if (event.detail === 0) return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label={t('home.topSellers')}
      className={`group relative order-2 min-h-[max(72svh,520px)] touch-pan-y overflow-hidden bg-secondary tablet:min-h-0 ${className}`}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        const next = event.relatedTarget;
        if (!(next instanceof Node) || !event.currentTarget.contains(next)) {
          setFocused(false);
          setForcePlay(false);
        }
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        pointerStart.current = null;
      }}
      onClickCapture={handleClickCapture}
    >
      <Link
        key={active.id}
        to={`/products/${active.handle}`}
        prefetch="intent"
        className="animate-hero-slide absolute inset-0 block"
      >
        <span className="sr-only">
          {t('product.view', {title: active.title})}
        </span>

        {image ? (
          <span
            aria-hidden="true"
            data-hero-media=""
            className="absolute inset-0 block overflow-hidden"
          >
            <Image
              data={image}
              alt={image.altText || active.title}
              loading="eager"
              fetchPriority="high"
              sizes="(min-width: 800px) 57vw, 100vw"
              className="animate-hero-reveal absolute inset-0 h-full w-full object-cover object-[center_30%] transition-transform duration-[1400ms] group-hover:scale-[1.025]"
            />
          </span>
        ) : null}

        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-t from-ink/55 via-ink/10 to-transparent"
        />

        <span
          aria-hidden="true"
          className="absolute bottom-[78px] left-4 right-4 block max-w-[calc(100%-2rem)] border border-white/40 bg-paper/[0.92] px-5 py-4 text-left shadow-stack backdrop-blur-md transition-transform duration-500 group-hover:-translate-y-1 tablet:bottom-6 tablet:left-6 tablet:right-auto tablet:max-w-[min(320px,calc(100%-270px))]"
        >
          <span className="block text-[10px] font-medium uppercase tracking-[0.18em] text-primary">
            {t('home.bestsellerRank', {rank: activeIndex + 1})}
            {active.productType ? ` · ${active.productType}` : ''}
          </span>

          <span className="mt-2 block font-display text-xl font-medium leading-tight text-ink">
            {active.title}
          </span>

          <span className="mt-3 flex items-center justify-between gap-5 text-xs tracking-wide text-primary">
            <Money
              as="span"
              data={active.priceRange.minVariantPrice}
              withoutTrailingZeros
            />
            <span className="inline-flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.14em]">
              {t('home.viewPiece')}
              <Icon
                name="arrow"
                className="h-[14px] w-[14px] transition-transform group-hover:translate-x-[3px]"
              />
            </span>
          </span>
        </span>
      </Link>

      <p
        className="sr-only"
        aria-live={focused ? 'polite' : 'off'}
        aria-atomic="true"
      >
        {t('home.slideStatus', {
          index: activeIndex + 1,
          total: count,
          title: active.title,
        })}
      </p>

      <div className="absolute inset-x-4 bottom-4 z-20 flex flex-row-reverse items-center justify-between gap-2 tablet:inset-x-auto tablet:right-6 tablet:bottom-6 tablet:flex-col tablet:items-end">
        <div className="flex items-center border border-white/30 bg-paper/90 shadow-stack backdrop-blur-md">
          {count > 1 ? (
            <button
              type="button"
              onClick={() => move(-1)}
              aria-label={t('home.previousSlide')}
              className="grid h-[44px] w-[44px] place-items-center border-r border-line transition-colors hover:bg-paper"
            >
              <Icon name="chevronLeft" className="h-4 w-4" />
            </button>
          ) : null}

          {!reducedMotion ? (
            <button
              type="button"
              onClick={togglePaused}
              aria-label={
                userPaused ? t('home.playSlideshow') : t('home.pauseSlideshow')
              }
              className="grid h-[44px] w-[44px] place-items-center border-r border-line transition-colors hover:bg-paper"
            >
              {userPaused ? (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-4 w-4 fill-current"
                >
                  <path d="M8 5v14l11-7L8 5Z" />
                </svg>
              ) : (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-4 w-4 fill-current"
                >
                  <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
                </svg>
              )}
            </button>
          ) : null}

          {count > 1 ? (
            <button
              type="button"
              onClick={() => move(1)}
              aria-label={t('home.nextSlide')}
              className="grid h-[44px] w-[44px] place-items-center transition-colors hover:bg-paper"
            >
              <Icon name="chevronRight" className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        <div
          role="group"
          aria-label={t('home.chooseSlide')}
          className="flex h-[44px] items-center bg-ink/30 px-1 backdrop-blur-md"
        >
          {products.map((product, index) => {
            const isActive = index === activeIndex;

            return (
              <button
                key={product.id}
                type="button"
                onClick={() => goTo(index)}
                aria-label={t('home.showSlide', {
                  index: index + 1,
                  title: product.title,
                })}
                aria-current={index === activeIndex ? 'true' : undefined}
                className="grid h-[44px] w-[44px] place-items-center"
              >
                <span className="relative block h-[3px] w-6 overflow-hidden rounded-full bg-white/35">
                  <span
                    ref={isActive ? activeFillRef : undefined}
                    aria-hidden="true"
                    data-progress-fill=""
                    className="absolute inset-y-0 left-0 block bg-white transition-[width] duration-75 ease-linear"
                    style={
                      isActive
                        ? undefined
                        : {width: index < activeIndex ? '100%' : '0%'}
                    }
                  />
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
