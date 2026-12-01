import {useEffect, useRef, useState} from 'react';
import {Link} from 'react-router';
import {Image} from '@shopify/hydrogen';
import type {CatalogProduct} from '~/lib/jeweliette-catalog';
import {Icon} from '~/components/shared/Icon';
import {Money} from '~/components/shared/Money';
import {useTranslation} from '~/lib/i18n';

const AUTOPLAY_INTERVAL_MS = 5000;
const PROGRESS_TICK_MS = 50;

type Props = {
  products: CatalogProduct[];
  className?: string;
};

/**
 * Home hero slideshow of the store's best-selling products. Autoplays while
 * nothing inside it is focused; every slide links to its product page.
 */
export function ProductSlideshow({products, className = ''}: Props) {
  const t = useTranslation();
  const [activeIndex, setActiveIndex] = useState(0);
  const [focused, setFocused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const progressRef = useRef(0);
  const activeFillRef = useRef<HTMLSpanElement>(null);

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
    if (focused || reducedMotion || count < 1) return;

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
  }, [count, focused, reducedMotion]);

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

  return (
    <section
      aria-roledescription="carousel"
      aria-label={t('home.topSellers')}
      className={`group relative order-1 min-h-[max(72svh,520px)] overflow-hidden bg-secondary tablet:order-2 tablet:min-h-0 ${className}`}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        const next = event.relatedTarget;
        if (!(next instanceof Node) || !event.currentTarget.contains(next)) {
          setFocused(false);
        }
      }}
    >
      <Link
        key={active.id}
        to={`/products/${active.handle}`}
        prefetch="intent"
        aria-label={t('product.view', {title: active.title})}
        className="absolute inset-0 block"
      >
        {image ? (
          <Image
            data={image}
            alt={image.altText || active.title}
            loading="eager"
            fetchPriority="high"
            sizes="(min-width: 800px) 57vw, 100vw"
            className="animate-hero-reveal absolute inset-0 h-full w-full object-cover object-[center_30%] transition-transform duration-[1400ms] group-hover:scale-[1.025]"
          />
        ) : null}

        <div className="absolute bottom-[76px] left-[16px] min-w-[235px] max-w-[calc(100%_-_32px)] bg-paper/[0.86] px-[20px] py-[16px] text-left backdrop-blur-[8px] tablet:bottom-[25px] tablet:left-[25px] tablet:max-w-[calc(100%_-_50px)]">
          <p className="text-[8px] uppercase tracking-[1.5px]">
            {t('home.bestsellerRank', {rank: activeIndex + 1})}
            {active.productType ? ` · ${active.productType}` : ''}
          </p>

          <b className="mt-[5px] block font-display text-[17px] font-medium leading-tight">
            {active.title}
          </b>

          <span className="mt-2.5 flex items-center justify-between gap-5 text-[8px] tracking-[0.5px] text-primary">
            <Money
              as="span"
              data={active.priceRange.minVariantPrice}
              withoutTrailingZeros
            />
            <Icon
              name="arrow"
              className="h-[14px] w-[14px] transition-transform group-hover:translate-x-[3px]"
            />
          </span>
        </div>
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

      {count ? (
        <div className="absolute bottom-[16px] left-[16px] right-[16px] z-20 flex flex-row-reverse items-center justify-between tablet:bottom-[25px] tablet:left-auto tablet:right-[25px] tablet:flex-col tablet:items-end tablet:justify-start tablet:gap-3">
          {count > 1 ? (
            <div className="flex">
              <button
                type="button"
                onClick={() => move(-1)}
                aria-label={t('home.previousSlide')}
                className="grid h-[44px] w-[44px] place-items-center border-r border-line bg-paper/[0.88] backdrop-blur-[8px]"
              >
                <Icon name="arrow" className="h-[16px] w-[16px] rotate-180" />
              </button>
              <button
                type="button"
                onClick={() => move(1)}
                aria-label={t('home.nextSlide')}
                className="grid h-[44px] w-[44px] place-items-center bg-paper/[0.88] backdrop-blur-[8px]"
              >
                <Icon name="arrow" className="h-[16px] w-[16px]" />
              </button>
            </div>
          ) : null}

          <div
            role="group"
            aria-label={t('home.chooseSlide')}
            className="flex h-[24px] items-center gap-[7px] bg-ink/[0.28] px-[8px] backdrop-blur-[6px]"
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
                  aria-current={
                    index === activeIndex ? 'true' : undefined
                  }
                  className="relative grid h-[14px] w-[20px] place-items-center before:absolute before:-inset-x-[3px] before:-inset-y-[15px] before:content-['']"
                >
                  <span className="relative block h-0.5 w-[20px] overflow-hidden bg-white/30">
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
      ) : null}
    </section>
  );
}
