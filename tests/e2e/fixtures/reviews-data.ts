/**
 * Fixed reviews for the E2E build (US-061), shared by the fixture client and
 * the specs. Never real or seeded store data.
 */

type FixtureReview = {
  rating: number;
  text: string;
  /** Missing on one record: the store then dates it by its last edit. */
  submittedAt?: string;
  demo?: boolean;
  draft?: boolean;
};

/** Last edit of every record, so only `submittedAt` can give the right order. */
export const FIXTURE_UPDATED_AT = '2026-10-15T12:00:00Z';

// Written out of order on purpose. No review has 1 star (the empty state).
const NAMED: FixtureReview[] = [
  {rating: 4, text: 'Fixture tie A', submittedAt: '2026-11-20T10:00:00Z'},
  {rating: 4, text: 'Fixture tie B', submittedAt: '2026-11-20T10:00:00Z'},
  {rating: 5, text: 'Fixture oldest, five stars', submittedAt: '2026-08-20T09:00:00Z', demo: true},
  {rating: 3, text: 'Fixture newest, three stars', submittedAt: '2026-12-01T09:00:00Z', demo: true},
  {rating: 2, text: 'Fixture dated by its last edit'},
  {rating: 5, text: 'Fixture draft, never shown', submittedAt: '2026-12-05T09:00:00Z', draft: true},
];

/** 20 more, one a day before the named ones: 4, 4, 4, 5 stars in turn. */
const FILLER: FixtureReview[] = Array.from({length: 20}, (_, index) => ({
  rating: index % 4 === 3 ? 5 : 4,
  text: `Fixture review ${index + 1}`,
  submittedAt: new Date(Date.UTC(2026, 9, 10 - index, 9)).toISOString(),
}));

export const FIXTURE_REVIEWS = [...NAMED, ...FILLER];

/** Ratings without a comment: in the average and total, not in the list. */
export const FIXTURE_STAR_ONLY = [1, 5];

export const FIXTURE_PUBLISHED = FIXTURE_REVIEWS.filter((review) => !review.draft);

/** Published fixture reviews with this many stars. */
export const fixtureCount = (rating: number) =>
  FIXTURE_PUBLISHED.filter((review) => review.rating === rating).length;

/**
 * Some products have no reviews, so the specs can reach the invitation as
 * well. Decided by the product ID, the only thing the client is given; the first
 * products of mock.shop (CI) include both kinds.
 */
export function fixtureHasReviews(productId: string): boolean {
  const digits = [...productId].filter((char) => /\d/.test(char)).map(Number);
  return digits.reduce((sum, digit) => sum + digit, 0) % 7 !== 0;
}
