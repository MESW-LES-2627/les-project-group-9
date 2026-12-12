import {
  PRODUCT_PAGE_CONTAINER,
  PRODUCT_PAGE_GRID,
} from '~/components/product/product-page-layout';
import {useTranslation} from '~/lib/i18n';

/**
 * Full-page loading state shown over the product page until its primary media
 * is ready. The real page stays server-rendered behind it. Mirrors the layout:
 * rail and lead image, then the purchase panel.
 */
export function ProductPageSkeleton() {
  const t = useTranslation();

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={t('common.loading')}
      className="fixed inset-0 z-40 overflow-hidden bg-cream"
    >
      <span className="sr-only">{t('common.loading')}</span>

      <div aria-hidden="true" className={`${PRODUCT_PAGE_CONTAINER} pt-[90px]`}>
        <div className="mb-6 h-3 w-56 animate-pulse bg-secondary/60" />

        <div className={PRODUCT_PAGE_GRID}>
          <div className="lg:grid lg:grid-cols-[52px_minmax(0,1fr)] lg:gap-4">
            <div className="hidden space-y-1.5 lg:block">
              {[0, 1, 2, 3].map((index) => (
                <div
                  key={index}
                  className="size-[44px] animate-pulse rounded-[3px] bg-secondary/60"
                />
              ))}
            </div>
            <div className="aspect-[4/5] animate-pulse bg-secondary lg:aspect-square" />
          </div>

          <div className="space-y-4">
            <div className="h-3 w-24 animate-pulse bg-secondary/60" />
            <div className="h-10 w-3/4 animate-pulse bg-secondary/70" />
            <div className="h-5 w-24 animate-pulse bg-secondary/60" />
            <div className="mt-8 h-px bg-line" />
            <div className="flex gap-3">
              <div className="size-[62px] animate-pulse rounded-[6px] bg-secondary/60" />
              <div className="size-[62px] animate-pulse rounded-[6px] bg-secondary/60" />
            </div>
            <div className="flex gap-2">
              <div className="h-[52px] flex-1 animate-pulse rounded-[4px] bg-secondary/50" />
              <div className="size-[52px] animate-pulse rounded-[4px] bg-secondary/50" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="h-[48px] animate-pulse rounded-[4px] bg-secondary/40" />
              <div className="h-[48px] animate-pulse rounded-[4px] bg-secondary/40" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
