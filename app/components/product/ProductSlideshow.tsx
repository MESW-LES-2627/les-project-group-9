import {useEffect, useState} from 'react';
import {Link} from 'react-router';
import {Image} from '@shopify/hydrogen';
import type {CatalogProduct} from '~/lib/jeweliette-catalog';
import {Icon} from '~/components/shared/Icon';
import {Money} from '~/components/shared/Money';
import {useTranslation} from '~/lib/i18n';

const AUTOPLAY_INTERVAL_MS = 5000;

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

  const count = products.length;

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;

    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(query.matches);

    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (focused || reducedMotion || count < 2) return;

    const interval = window.setInterval(() => {
      if (!document.hidden) {
        setActiveIndex((current) => (current + 1) % count);
      }
    }, AUTOPLAY_INTERVAL_MS);

    return () => window.clearInterval(interval);
  }, [count, focused, reducedMotion]);

  useEffect(() => {
    if (count && activeIndex >= count) setActiveIndex(0);
  }, [activeIndex, count]);

  if (!count) return null;

  const active = products[activeIndex] ?? products[0];
  const image = active.featuredImage ?? active.images?.nodes[0] ?? null;

  const move = (direction: number) => {
    setActiveIndex((current) => (current + direction + count) % count);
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
            sizes="(min-width: 800px) 57vw, 100vw"
            className="animate-hero-reveal absolute inset-0 h-full w-full object-cover object-[center_30%] transition-transform duration-[1400ms] group-hover:scale-[1.025]"
          />
        ) : null}

        <div className="absolute bottom-[76px] left-4 min-w-[235px] max-w-[calc(100%_-_2rem)] bg-paper/[0.86] px-5 py-4 text-left backdrop-blur-[8px] tablet:bottom-[25px] tablet:left-[25px] tablet:max-w-[calc(100%_-_50px)]">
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
              className="h-3.5 w-3.5 transition-transform group-hover:translate-x-[3px]"
            />
          </span>
        </div>
      </Link>

      <span className="absolute right-6 top-6 z-10 text-[9px] tracking-[2px] text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.5)]">
        {String(activeIndex + 1).padStart(2, '0')} /{' '}
        {String(count).padStart(2, '0')}
      </span>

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

      {count > 1 ? (
        <div className="absolute bottom-4 left-4 right-4 z-20 flex flex-row-reverse items-center justify-between tablet:bottom-[25px] tablet:left-auto tablet:right-[25px] tablet:flex-col tablet:items-end tablet:justify-start tablet:gap-3">
          <div className="flex">
            <button
              type="button"
              onClick={() => move(-1)}
              aria-label={t('home.previousSlide')}
              className="grid h-11 w-11 place-items-center border-r border-line bg-paper/[0.88] backdrop-blur-[8px]"
            >
              <Icon name="arrow" className="h-4 w-4 rotate-180" />
            </button>
            <button
              type="button"
              onClick={() => move(1)}
              aria-label={t('home.nextSlide')}
              className="grid h-11 w-11 place-items-center bg-paper/[0.88] backdrop-blur-[8px]"
            >
              <Icon name="arrow" className="h-4 w-4" />
            </button>
          </div>

          <div
            role="group"
            aria-label={t('home.chooseSlide')}
            className="flex items-center gap-[7px] bg-ink/[0.28] px-2 py-[5px] backdrop-blur-[6px]"
          >
            {products.map((product, index) => (
              <button
                key={product.id}
                type="button"
                onClick={() => setActiveIndex(index)}
                aria-label={t('home.showSlide', {
                  index: index + 1,
                  title: product.title,
                })}
                aria-current={
                  index === activeIndex ? 'true' : undefined
                }
                className="relative grid h-6 w-5 place-items-center before:absolute before:-inset-x-[3px] before:-inset-y-[10px] before:content-['']"
              >
                <span
                  className={`block h-0.5 transition-[width,background-color] duration-300 ${
                    index === activeIndex
                      ? 'w-[34px] bg-white'
                      : 'w-5 bg-white/50'
                  }`}
                />
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
