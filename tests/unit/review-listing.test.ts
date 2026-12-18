import {describe, expect, it} from 'vitest';
import type {PublicComment} from '~/lib/ratings/comment-store.server';
import {
  isReviewParam,
  listReviews,
  parseReviewQuery,
  REVIEWS_PER_PAGE,
  reviewSearch,
  withReviewParams,
  type ReviewQuery,
} from '~/lib/ratings/review-listing';

const DEFAULT: ReviewQuery = {sort: 'newest', rating: null, page: 1};
const parse = (search: string) => parseReviewQuery(new URLSearchParams(search));
const search = (current: string, change: Partial<ReviewQuery>) =>
  reviewSearch(new URLSearchParams(current), change);

/** Comments newest first, as the store returns them; the text is the position. */
const comments = (...ratings: number[]): PublicComment[] =>
  ratings.map((rating, index) => ({
    rating,
    text: String(index),
    date: '2026-11-01T00:00:00Z',
    source: 'buyer',
  }));
const texts = (list: {items: PublicComment[]}) => list.items.map((item) => item.text).join('');

describe('parseReviewQuery', () => {
  it('shows the newest reviews of every rating by default', () => {
    expect(parse('')).toEqual(DEFAULT);
    expect(parse('Color=Gold')).toEqual(DEFAULT);
  });

  it('reads the sort, the star filter and the page', () => {
    expect(parse('review_sort=lowest&review_rating=2&review_page=3')).toEqual({
      sort: 'lowest',
      rating: 2,
      page: 3,
    });
  });

  it.each([
    'review_sort=oldest',
    'review_sort=HIGHEST',
    'review_sort=constructor',
    'review_rating=0',
    'review_rating=6',
    'review_rating=4.5',
    'review_rating=05',
    'review_rating=abc',
    'review_rating=',
    'review_page=0',
    'review_page=-1',
    'review_page=1.5',
    'review_page=1e3',
    'review_page=99999',
    'review_page=NaN',
  ])('ignores the unknown value in %s', (value) => {
    expect(parse(value)).toEqual(DEFAULT);
  });

  it('accepts pages up to 9999', () => {
    expect(parse('review_page=9999')).toEqual({...DEFAULT, page: 9999});
    expect(parse('review_page=10000')).toEqual(DEFAULT);
  });

  it('reads the first of a repeated parameter', () => {
    expect(parse('review_sort=lowest&review_sort=highest')).toEqual({...DEFAULT, sort: 'lowest'});
  });

  it('keeps the valid values beside an invalid one', () => {
    expect(parse('review_sort=highest&review_rating=9')).toEqual({...DEFAULT, sort: 'highest'});
  });
});

describe('reviewSearch', () => {
  it('leaves defaults out and keeps the product options', () => {
    expect(search('Color=Gold', {})).toBe('?Color=Gold');
    expect(search('Color=Gold', {sort: 'highest'})).toBe('?Color=Gold&review_sort=highest');
    expect(search('Color=Gold&review_sort=highest', {sort: 'newest'})).toBe('?Color=Gold');
  });

  it('starts again at the first page when the sort or the filter changes', () => {
    const current = 'review_sort=highest&review_rating=5&review_page=3';
    expect(search(current, {sort: 'lowest'})).toBe('?review_sort=lowest&review_rating=5');
    expect(search(current, {rating: 4})).toBe('?review_sort=highest&review_rating=4');
    expect(search(current, {rating: null})).toBe('?review_sort=highest');
  });

  it('keeps the sort and the filter when showing more', () => {
    expect(search('review_sort=highest&review_rating=5', {page: 2})).toBe(
      '?review_sort=highest&review_rating=5&review_page=2',
    );
  });

  it('drops invalid values from the link', () => {
    expect(search('review_sort=oldest&review_rating=9', {})).toBe('?');
  });
});

describe('withReviewParams', () => {
  it('keeps the whole review state when the variant changes, and nothing else', () => {
    expect(
      withReviewParams(
        'Color=Silver',
        new URLSearchParams('Color=Gold&review_sort=highest&review_rating=5&review_page=2&utm=x'),
      ),
    ).toBe('Color=Silver&review_sort=highest&review_rating=5&review_page=2');
  });

  it('changes nothing without a review state', () => {
    expect(withReviewParams('Color=Silver', new URLSearchParams('Color=Gold'))).toBe('Color=Silver');
  });

  it('tells review parameters from product options', () => {
    expect(['review_sort', 'review_rating', 'review_page'].every(isReviewParam)).toBe(true);
    expect(['Color', 'Size', 'review'].some(isReviewParam)).toBe(false);
  });
});

describe('listReviews', () => {
  it('keeps the newest first by default', () => {
    expect(texts(listReviews(comments(3, 5, 1), DEFAULT))).toBe('012');
  });

  it('sorts by rating and breaks ties with the newest first', () => {
    const list = comments(4, 5, 1, 5, 4, 1);
    expect(texts(listReviews(list, {...DEFAULT, sort: 'highest'}))).toBe('130425');
    expect(texts(listReviews(list, {...DEFAULT, sort: 'lowest'}))).toBe('250413');
  });

  it('shows only the chosen rating and counts every rating', () => {
    const list = listReviews(comments(5, 4, 5, 2), {...DEFAULT, rating: 5});
    expect(texts(list)).toBe('02');
    expect(list).toMatchObject({matching: 2, total: 4, counts: {1: 0, 2: 1, 3: 0, 4: 1, 5: 2}});
  });

  it('is empty for a rating nobody gave', () => {
    expect(listReviews(comments(5, 4), {...DEFAULT, rating: 1})).toMatchObject({
      items: [],
      matching: 0,
      total: 2,
    });
  });

  it('shows the first N pages and never a page that adds nothing', () => {
    const list = comments(...Array.from({length: 25}, () => 5));
    const shown = (page: number) => listReviews(list, {...DEFAULT, page});
    expect(shown(1).items).toHaveLength(REVIEWS_PER_PAGE);
    expect(shown(2).items).toHaveLength(20);
    expect(shown(3).items).toHaveLength(25);
    expect(shown(50)).toMatchObject({matching: 25, query: {page: 3}});
    expect(shown(50).items).toHaveLength(25);
  });

  it('caps the page of a filtered list at its own last page', () => {
    const list = comments(...Array.from({length: 30}, (_, index) => (index % 3 === 0 ? 4 : 5)));
    expect(listReviews(list, {...DEFAULT, rating: 4, page: 50})).toMatchObject({
      matching: 10,
      query: {rating: 4, page: 1},
    });
  });

  it('does not change the list it was given (it may be cached)', () => {
    const list = comments(1, 5);
    listReviews(list, {...DEFAULT, sort: 'highest'});
    expect(list.map((comment) => comment.rating)).toEqual([1, 5]);
  });
});
