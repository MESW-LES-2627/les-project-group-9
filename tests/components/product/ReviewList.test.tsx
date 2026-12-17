import {configure, render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {createRoutesStub, Link, useLoaderData, useLocation} from 'react-router';
import {describe, expect, it} from 'vitest';
import {ReviewList} from '~/components/product/ReviewList';
import {LocaleContext, toAppLocale, type LocaleCode} from '~/lib/i18n';
import type {PublicComment} from '~/lib/ratings/comment-store.server';
import {listReviews, parseReviewQuery} from '~/lib/ratings/review-listing';

// The list with a real router and loader: every choice goes through the URL
// and the server-side listing, as on the product page.

const LANGUAGE = {en: 'EN', pt: 'PT_PT', fr: 'FR'} as const;

// Every choice waits for a loader and a re-render: slow under coverage on a
// busy CI machine, so the waits get more room than the 1 s default.
configure({asyncUtilTimeout: 4000});

/** 25 reviews, newest first: ratings 5,4,3,2 in turn and never 1. */
const REVIEWS: PublicComment[] = Array.from({length: 25}, (_, index) => ({
  rating: 5 - (index % 4),
  text: `Review ${index + 1}`,
  date: new Date(Date.UTC(2026, 10, 30 - index)).toISOString(),
  source: index === 0 ? 'example' : 'buyer',
}));

function renderList({
  search = '',
  reviews = REVIEWS,
  code = 'en',
  gate,
}: {
  search?: string;
  /** Read on every load, so a test can change it between loads. */
  reviews?: PublicComment[] | (() => PublicComment[]);
  code?: LocaleCode;
  /** Holds back every load after the first one. */
  gate?: Promise<void>;
} = {}) {
  let loads = 0;
  const Stub = createRoutesStub([
    {
      path: '/products/:handle',
      loader: async ({request}) => {
        if (loads++ > 0) await gate;
        const current = typeof reviews === 'function' ? reviews() : reviews;
        return listReviews(current, parseReviewQuery(new URL(request.url).searchParams));
      },
      HydrateFallback: () => null,
      Component: function Page() {
        const {search: current} = useLocation();
        return (
          <LocaleContext.Provider value={toAppLocale({language: LANGUAGE[code], country: 'US'})}>
            <div data-testid="url">{current}</div>
            <Link to="/elsewhere" data-testid="away" />
            <ReviewList list={useLoaderData<ReturnType<typeof listReviews>>()} />
          </LocaleContext.Provider>
        );
      },
    },
    {
      path: '/elsewhere',
      loader: async () => {
        await gate;
        return null;
      },
      Component: () => null,
    },
  ]);
  render(<Stub initialEntries={[`/products/piece${search}`]} />);
}

const items = () => within(screen.getByRole('list')).getAllByRole('listitem');
const url = () => screen.getByTestId('url').textContent;
const status = () => screen.getByRole('status').textContent?.replace(/\s+/g, ' ').trim();

describe('ReviewList', {timeout: 15_000}, () => {
  it('shows the ten newest reviews, how many there are and the count per star', async () => {
    renderList();
    const filter = await screen.findByRole('group', {name: 'Filter by rating'});

    expect(items()).toHaveLength(10);
    expect(items()[0]).toHaveTextContent('Review 1');
    expect(status()).toBe('Showing 10 of 25 reviews Sorted by: Newest');
    expect(within(filter).getAllByRole('link').map((link) => link.textContent)).toEqual([
      'All (25)',
      '5 stars (7)',
      '4 stars (6)',
      '3 stars (6)',
      '2 stars (6)',
      '1 star (0)',
    ]);
    expect(within(filter).getByRole('link', {name: 'All (25)'})).toHaveAttribute('aria-current', 'true');
    expect(screen.queryByRole('link', {name: 'Clear filter'})).not.toBeInTheDocument();
  });

  it('reorders the list by highest and lowest rating, and announces it', async () => {
    const user = userEvent.setup();
    renderList();
    const sort = await screen.findByRole('combobox', {name: 'Sort by'});

    await user.selectOptions(sort, 'Highest rating');
    await waitFor(() => expect(items()[1]).toHaveTextContent('Review 5'));
    expect(url()).toBe('?review_sort=highest');
    expect(status()).toBe('Showing 10 of 25 reviews Sorted by: Highest rating');

    await user.selectOptions(sort, 'Lowest rating');
    await waitFor(() => expect(items()[0]).toHaveTextContent('Rated 2 out of 5'));
    expect(sort).toHaveFocus();

    await user.selectOptions(sort, 'Newest');
    await waitFor(() => expect(items()[0]).toHaveTextContent('Review 1'));
    expect(url()).toBe('');
  });

  it('filters by star from the keyboard and keeps focus on the choice', async () => {
    const user = userEvent.setup();
    renderList();
    const four = await screen.findByRole('link', {name: '4 stars (6)'});

    four.focus();
    await user.keyboard('{Enter}');

    await waitFor(() => expect(items()).toHaveLength(6));
    for (const item of items()) expect(item).toHaveTextContent('Rated 4 out of 5');
    expect(url()).toBe('?review_rating=4');
    expect(status()).toContain('Showing 6 of 6 reviews rated 4 out of 5');
    expect(four).toHaveAttribute('aria-current', 'true');
    expect(four).toHaveFocus();
  });

  it('explains an empty filter and clears it without losing focus', async () => {
    const user = userEvent.setup();
    renderList({search: '?Color=Gold&review_sort=lowest&review_rating=1'});

    await waitFor(() => expect(status()).toContain('No reviews rated 1 out of 5.'));
    expect(screen.queryByRole('list')).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', {name: 'Clear filter'}));

    await waitFor(() => expect(items()).toHaveLength(10));
    expect(url()).toBe('?Color=Gold&review_sort=lowest');
    expect(screen.getByRole('link', {name: 'All (25)'})).toHaveFocus();
  });

  it('shows ten more each time and moves focus to the first new review', async () => {
    const user = userEvent.setup();
    renderList();

    await user.click(await screen.findByRole('link', {name: 'Show more reviews'}));
    await waitFor(() => expect(items()).toHaveLength(20));
    expect(url()).toBe('?review_page=2');
    expect(items()[10]).toHaveFocus();

    await user.click(screen.getByRole('link', {name: 'Show more reviews'}));
    await waitFor(() => expect(items()).toHaveLength(25));
    expect(items()[20]).toHaveFocus();
    expect(screen.queryByRole('link', {name: 'Show more reviews'})).not.toBeInTheDocument();
  });

  it('renders a shared link and starts again at ten when the sort changes', async () => {
    const user = userEvent.setup();
    renderList({search: '?review_sort=highest&review_page=2'});

    const sort = await screen.findByRole('combobox', {name: 'Sort by'});
    expect(sort).toHaveValue('highest');
    expect(items()).toHaveLength(20);

    await user.selectOptions(sort, 'Lowest rating');
    await waitFor(() => expect(items()).toHaveLength(10));
    expect(url()).toBe('?review_sort=lowest');
  });

  it('keeps the list, marked busy, while a choice loads', async () => {
    const user = userEvent.setup();
    let open = () => {};
    const gate = new Promise<void>((resolve) => {
      open = resolve;
    });
    renderList({gate});

    await user.click(await screen.findByRole('link', {name: '2 stars (6)'}));

    await waitFor(() => expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'true'));
    expect(items()).toHaveLength(10);
    expect(screen.getByRole('link', {name: '2 stars (6)'})).toHaveAttribute('aria-current', 'true');

    open();
    await waitFor(() => expect(items()).toHaveLength(6));
    expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'false');
  });

  it('starts again at ten when the filter changes after "Show more"', async () => {
    const user = userEvent.setup();
    renderList({search: '?review_page=2'});

    await user.click(await screen.findByRole('link', {name: '5 stars (7)'}));
    await waitFor(() => expect(items()).toHaveLength(7));
    expect(url()).toBe('?review_rating=5');

    await user.click(screen.getByRole('link', {name: 'All (25)'}));
    await waitFor(() => expect(items()).toHaveLength(10));
    expect(url()).toBe('');
  });

  it('does not mark the list busy while leaving the page', async () => {
    const user = userEvent.setup();
    // A review state that the next URL does not have, so only the path tells them apart.
    renderList({search: '?review_sort=highest', gate: new Promise<void>(() => {})});
    await screen.findByRole('list');

    await user.click(screen.getByTestId('away'));

    // The next page is still loading; the reviews are not what is changing.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'false');
  });

  it('moves focus nowhere when "Show more" brings no new review', async () => {
    const user = userEvent.setup();
    let current = REVIEWS;
    renderList({reviews: () => current});
    const more = await screen.findByRole('link', {name: 'Show more reviews'});
    // Reviews were unpublished between the two loads.
    current = REVIEWS.slice(0, 10);

    await user.click(more);

    await waitFor(() => expect(url()).toBe('?review_page=2'));
    await waitFor(() => expect(screen.queryByRole('link', {name: 'Show more reviews'})).not.toBeInTheDocument());
    expect(items()).toHaveLength(10);
    for (const item of items()) expect(item).not.toHaveFocus();
  });

  it('labels demo reviews as examples and real ones as verified', async () => {
    renderList();
    await screen.findByRole('list');
    expect(items()[0]).toHaveTextContent('Example review');
    expect(items()[0]).not.toHaveTextContent('Verified buyer');
    expect(items()[1]).toHaveTextContent('Verified buyer');
  });

  it('offers no controls without written reviews', async () => {
    renderList({reviews: []});
    expect(await screen.findByText('No written comments yet.')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it.each([
    ['pt', 'Ordenar por', 'Melhor avaliação', 'Filtrar por avaliação', '1 estrela (0)', 'A mostrar 6 de 6 avaliações com 4 de 5', 'Limpar filtro', 'Avaliação de exemplo'],
    ['fr', 'Trier par', 'Meilleures notes', 'Filtrer par note', '1 étoile (0)', '6 avis affichés sur 6, notés 4 sur 5', 'Effacer le filtre', 'Avis d’exemple'],
  ] as const)('is translated in %s', async (code, sort, highest, filter, oneStar, showing, clear, example) => {
    const user = userEvent.setup();
    renderList({code});
    expect(await screen.findByRole('combobox', {name: sort})).toBeInTheDocument();
    expect(screen.getByRole('option', {name: highest})).toBeInTheDocument();
    expect(within(screen.getByRole('group', {name: filter})).getByRole('link', {name: oneStar})).toBeInTheDocument();
    expect(items()[0]).toHaveTextContent(example);

    await user.click(screen.getByRole('link', {name: /^4 /}));
    await waitFor(() => expect(status()).toContain(showing));
    expect(screen.getByRole('link', {name: clear})).toBeInTheDocument();
  });
});
