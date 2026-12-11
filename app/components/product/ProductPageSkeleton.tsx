import {
  PRODUCT_PAGE_CONTAINER,
  PRODUCT_PAGE_GRID,
} from '~/components/product/product-page-layout';
import {useTranslation} from '~/lib/i18n';

/**
 * Full-page loading state shown over the product page until its primary media
 * is ready. The real page stays server-rendered behind it.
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

      <div
        aria-hidden="true"
        className={`${PRODUCT_PAGE_CONTAINER} pt-[90px]`}
      >
        <div className="mb-6 h-3 w-56 animate-pulse bg-secondary/60" />

        <div className={PRODUCT_PAGE_GRID}>
          <div className="aspect-[4/5] animate-pulse bg-secondary" />

          <div className="space-y-4">
            <div className="h-10 w-3/4 animate-pulse bg-secondary/70" />
            <div className="h-5 w-24 animate-pulse bg-secondary/60" />
            <div className="mt-8 h-14 w-full animate-pulse bg-secondary/50" />
            <div className="h-14 w-full animate-pulse bg-secondary/50" />
            <div className="h-12 w-48 animate-pulse bg-secondary/60" />
          </div>
        </div>
      </div>
    </div>
  );
}
