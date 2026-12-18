import {useEffect, useId, useRef} from 'react';
import {Link, useLocation, useNavigate, useNavigation} from 'react-router';
import {StarRatingValue} from '~/components/account/StarRating';
import {formatDate, useLocale, useTranslation} from '~/lib/i18n';
import type {PublicComment} from '~/lib/ratings/comment-store.server';
import {RATING_VALUES} from '~/lib/ratings/rating';
import {
  parseReviewQuery,
  REVIEW_SORTS,
  reviewSearch,
  type ReviewList as ReviewListData,
  type ReviewQuery,
} from '~/lib/ratings/review-listing';

/**
 * A product's written reviews with the sort, star filter and "Show more"
 * controls (US-061). The state lives in the URL (`review_sort`,
 * `review_rating`, `review_page`) and the server sends the matching reviews,
 * so a link shows the same list and Back undoes a choice. No change scrolls.
 */
export function ReviewList({list}: {list: ReviewListData}) {
  const t = useTranslation();
  const headingId = useId();
  const location = useLocation();
  const navigation = useNavigation();
  const allRef = useRef<HTMLAnchorElement>(null);
  const {itemRef, focusAfterMore} = useFirstNewReviewFocus(list);

  if (list.total === 0) {
    return <p className="text-sm text-primary">{t('reviews.noComments')}</p>;
  }

  // While a choice loads, the controls already show it and the list is busy.
  const params = new URLSearchParams(location.search);
  const requested =
    navigation.location?.pathname === location.pathname
      ? new URLSearchParams(navigation.location.search)
      : params;
  const pending = reviewSearch(requested, {}) !== reviewSearch(params, {});
  const chosen = pending ? parseReviewQuery(requested) : list.query;
  const {rating} = list.query;
  const hrefFor = (change: Partial<ReviewQuery>) =>
    reviewSearch(params, change);

  return (
    <div>
      <h3 id={headingId} className="font-display text-xl">
        {t('reviews.commentsHeading')}
      </h3>

      <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <RatingFilter
          list={list}
          selected={chosen.rating}
          hrefFor={hrefFor}
          allRef={allRef}
        />
        <SortSelect selected={chosen.sort} hrefFor={hrefFor} />
      </div>

      <div className="mt-2 flex min-h-[44px] flex-wrap items-center gap-x-4 text-sm text-primary">
        <p role="status">
          {list.matching === 0 && rating !== null
            ? t('reviews.noneForRating', {stars: rating})
            : t(rating === null ? 'reviews.showing' : 'reviews.showingFiltered', {
                shown: list.items.length,
                count: list.matching,
                stars: rating ?? '',
              })}
          {/* Announces a new order, which leaves the visible text unchanged. */}
          <span className="sr-only">
            {' '}
            {t('reviews.sortedBy', {
              sort: t(`reviews.sort.${list.query.sort}`),
            })}
          </span>
        </p>
        {rating !== null ? (
          <Link
            to={hrefFor({rating: null})}
            preventScrollReset
            // This link goes away with the filter, so focus moves first.
            onClick={() => allRef.current?.focus({preventScroll: true})}
            className="inline-flex min-h-[44px] items-center underline underline-offset-4 hover:text-bark"
          >
            {t('reviews.filter.clear')}
          </Link>
        ) : null}
      </div>

      {list.items.length > 0 ? (
        <ul
          aria-labelledby={headingId}
          aria-busy={pending}
          className={`divide-y divide-line border-y border-line transition-opacity motion-reduce:transition-none ${
            pending ? 'opacity-60' : ''
          }`}
        >
          {list.items.map((comment, index) => (
            // Comments have no public ID (it would identify the record), so
            // the position is the key; items hold no state of their own.
            // eslint-disable-next-line react/no-array-index-key
            <li key={index} ref={itemRef(index)} tabIndex={-1} className="space-y-2 py-5">
              <Review comment={comment} />
            </li>
          ))}
        </ul>
      ) : null}

      {list.items.length < list.matching ? (
        <Link
          to={hrefFor({page: list.query.page + 1})}
          preventScrollReset
          onClick={focusAfterMore}
          className="mt-6 inline-flex min-h-[44px] items-center border border-line px-6 text-xs uppercase tracking-widest hover:border-bark"
        >
          {t('reviews.showMore')}
        </Link>
      ) : null}
    </div>
  );
}

/**
 * Moves focus to the first review that "Show more" added. The link it was
 * activated from moves down or goes away, so focus would otherwise be lost or
 * skip the new reviews.
 */
function useFirstNewReviewFocus(list: ReviewListData) {
  const firstNew = useRef<HTMLLIElement | null>(null);
  const waitingFrom = useRef<number | null>(null);

  useEffect(() => {
    const from = waitingFrom.current;
    waitingFrom.current = null;
    // The link was there before the new reviews, so they are already in view.
    if (from !== null && list.items.length > from) {
      firstNew.current?.focus({preventScroll: true});
    }
  }, [list]);

  return {
    itemRef: (index: number) => (element: HTMLLIElement | null) => {
      if (index === waitingFrom.current) firstNew.current = element;
    },
    focusAfterMore: () => {
      waitingFrom.current = list.items.length;
    },
  };
}

function RatingFilter({
  list,
  selected,
  hrefFor,
  allRef,
}: {
  list: ReviewListData;
  selected: number | null;
  hrefFor: (change: Partial<ReviewQuery>) => string;
  allRef: React.RefObject<HTMLAnchorElement>;
}) {
  const t = useTranslation();
  const labelId = useId();
  const options = [null, ...[...RATING_VALUES].reverse()];
  return (
    <div role="group" aria-labelledby={labelId}>
      <p id={labelId} className="text-[11px] uppercase tracking-widest text-primary">
        {t('reviews.filterLabel')}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((value) => (
          <Link
            key={value ?? 'all'}
            ref={value === null ? allRef : undefined}
            to={hrefFor({rating: value})}
            preventScrollReset
            aria-current={value === selected ? 'true' : undefined}
            className={`inline-flex min-h-[44px] items-center border px-3 text-sm ${
              value === selected
                ? 'border-ink bg-ink text-white'
                : 'border-line bg-paper hover:border-bark'
            }`}
          >
            {value === null
              ? t('reviews.filter.all', {count: list.total})
              : `${t('rating.star', {count: value})} (${list.counts[value]})`}
          </Link>
        ))}
      </div>
    </div>
  );
}

function SortSelect({
  selected,
  hrefFor,
}: {
  selected: ReviewQuery['sort'];
  hrefFor: (change: Partial<ReviewQuery>) => string;
}) {
  const t = useTranslation();
  const navigate = useNavigate();
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-[11px] uppercase tracking-widest text-primary">
        {t('reviews.sortLabel')}
      </label>
      <select
        id={id}
        value={selected}
        onChange={(event) => {
          const sort = REVIEW_SORTS.find((value) => value === event.target.value);
          if (sort) void navigate(hrefFor({sort}), {preventScrollReset: true});
        }}
        className="min-h-[44px] w-full border border-line bg-paper px-3 text-[16px] sm:w-auto"
      >
        {REVIEW_SORTS.map((sort) => (
          <option key={sort} value={sort}>
            {t(`reviews.sort.${sort}`)}
          </option>
        ))}
      </select>
    </div>
  );
}

function Review({comment}: {comment: PublicComment}) {
  const t = useTranslation();
  const {tag} = useLocale();
  return (
    <>
      <StarRatingValue
        value={comment.rating}
        label={t('reviews.commentRating', {value: comment.rating})}
      />
      <p className="whitespace-pre-line break-words text-sm leading-7 text-ink">
        {comment.text}
      </p>
      <p className="text-xs uppercase tracking-wider text-primary">
        {t(comment.source === 'example' ? 'reviews.exampleReview' : 'reviews.verifiedBuyer')}
        {' · '}
        <time dateTime={comment.date}>{formatDate(comment.date, tag)}</time>
      </p>
    </>
  );
}
