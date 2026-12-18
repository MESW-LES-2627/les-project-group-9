import {useId} from 'react';
import {Link} from 'react-router';
import {StarRatingValue} from '~/components/account/StarRating';
import {ReviewList} from '~/components/product/ReviewList';
import {formatNumber, useLocale, useTranslation} from '~/lib/i18n';
import type {ProductReviewsView} from '~/lib/ratings/product-reviews.server';
import {filledStars, type RatingSummary} from '~/lib/ratings/reviews';

const SECTION = 'mt-20 border-t border-line pt-10';

/** Reviews section of the product page (US-060). */
export function ProductReviews({view}: {view: ProductReviewsView}) {
  const t = useTranslation();
  const headingId = useId();
  return (
    <section className={SECTION} aria-labelledby={headingId}>
      <h2 id={headingId} className="font-display text-2xl">
        {t('reviews.heading')}
      </h2>
      <div className="mt-6">
        <ReviewsBody view={view} />
      </div>
    </section>
  );
}

/** Shown while the product's reviews load. */
export function ProductReviewsLoading() {
  const t = useTranslation();
  return (
    <section className={SECTION}>
      <p role="status" className="text-sm text-primary">
        {t('reviews.loading')}
      </p>
    </section>
  );
}

/**
 * The rating summary beside the price (US-079): stars, average and count,
 * linking to the reviews section. Nothing when there is no rating yet or the
 * reviews could not be loaded.
 */
export function ProductRatingLink({view, href}: {view: ProductReviewsView; href: string}) {
  const t = useTranslation();
  const {tag} = useLocale();
  if (view.status !== 'ready' || view.summary.average === null) return null;
  return (
    <a href={href} className="flex min-h-[44px] items-center gap-2 text-sm hover:text-bark">
      <StarRatingValue
        value={filledStars(view.summary.average)}
        label={t('reviews.average', {average: formatNumber(view.summary.average, tag)})}
      />
      <span className="text-primary">{t('reviews.count', {count: view.summary.count})}</span>
    </a>
  );
}

function ReviewsBody({view}: {view: ProductReviewsView}) {
  const t = useTranslation();
  if (view.status === 'unavailable' || view.status === 'error') {
    return (
      <p role="status" className="text-sm text-primary">
        {t(view.status === 'error' ? 'reviews.error' : 'reviews.unavailable')}
      </p>
    );
  }
  if (view.summary.count === 0) return <EmptyReviews />;
  return (
    <div className="space-y-8">
      <ReviewSummary summary={view.summary} />
      <ReviewList list={view.reviews} />
    </div>
  );
}

function EmptyReviews() {
  const t = useTranslation();
  return (
    <div className="space-y-3 text-sm text-primary">
      <p>{t('reviews.empty')}</p>
      <Link
        to="/account/orders"
        className="inline-flex min-h-[44px] items-center underline underline-offset-4 hover:text-bark"
      >
        {t('reviews.emptyLink')}
      </Link>
    </div>
  );
}

function ReviewSummary({summary}: {summary: RatingSummary}) {
  const t = useTranslation();
  const {tag} = useLocale();
  if (summary.average === null) return null;
  const average = formatNumber(summary.average, tag);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <StarRatingValue
        value={filledStars(summary.average)}
        label={t('reviews.average', {average})}
      />
      <p className="text-sm text-primary">
        {t('reviews.count', {count: summary.count})}
      </p>
    </div>
  );
}
