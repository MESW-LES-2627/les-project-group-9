import {expect, test, type Page} from '@playwright/test';
import {FIXTURE_PUBLISHED, fixtureCount} from './fixtures/reviews-data';
import {seriousViolations} from './support/a11y';
import {expectTouchTarget} from './support/layout';
import {purchasePanel, waitForProductPage} from './support/product';
import {findReviewedProduct, reviewsSection} from './support/reviews';
import {waitForScrollToSettle} from './support/scroll';

// US-061: sort and filter a product's reviews. The build that Playwright serves
// has fixed reviews behind the real loader (docs/testing.md → Review fixture),
// so the order and the counts are known on any catalog. Nothing asserts
// product names or prices.

test.describe.configure({timeout: 90_000});

const TOTAL = FIXTURE_PUBLISHED.length;

const items = (page: Page) => reviewsSection(page).getByRole('listitem');
const status = (page: Page) => reviewsSection(page).getByRole('status');
const sortBy = (page: Page) => reviewsSection(page).getByRole('combobox', {name: 'Sort by'});
const showMore = (page: Page) => reviewsSection(page).getByRole('link', {name: 'Show more reviews'});
const filterBy = (page: Page, name: RegExp) =>
  reviewsSection(page).getByRole('group', {name: 'Filter by rating'}).getByRole('link', {name});

const texts = async (page: Page) =>
  (await items(page).allInnerTexts()).map((text) => /Fixture[^\n]*/.exec(text)?.[0]);

/** Stars of every listed review, top to bottom. */
const stars = async (page: Page) =>
  (await items(page).allInnerTexts()).map((text) => Number(/Rated (\d) out of 5/.exec(text)?.[1]));

const param = (page: Page, name: string) => new URL(page.url()).searchParams.get(name);

// Found once per worker: the search can open many product pages.
let reviewedPath: string | null = null;

async function openReviews(page: Page) {
  if (reviewedPath) {
    await page.goto(reviewedPath);
    await waitForProductPage(page);
  } else {
    reviewedPath = await findReviewedProduct(page, true);
  }
  if (!reviewedPath) throw new Error('The catalog has no product with fixture reviews');
  await expect(items(page)).toHaveCount(10);
  return reviewedPath;
}

/** Opens a review list state directly, as from a shared link. */
async function openState(page: Page, path: string, search: string) {
  await page.goto(`${path}?${search}`);
  await waitForProductPage(page);
}

test('sorting by highest, lowest and newest reorders the reviews', async ({page}) => {
  await openReviews(page);
  // Newest first by the review's own date; equal dates keep a fixed order.
  expect((await texts(page)).slice(0, 4)).toEqual([
    'Fixture newest, three stars',
    'Fixture tie A',
    'Fixture tie B',
    'Fixture dated by its last edit',
  ]);
  await expect(reviewsSection(page)).not.toContainText('Fixture draft');

  await sortBy(page).selectOption({label: 'Highest rating'});
  await expect(items(page).first()).toContainText('Rated 5 out of 5');
  const highest = await stars(page);
  expect(highest).toEqual([...highest].sort((a, b) => b - a));
  expect(param(page, 'review_sort')).toBe('highest');

  await sortBy(page).selectOption({label: 'Lowest rating'});
  await expect(items(page).first()).toContainText('Rated 2 out of 5');
  const lowest = await stars(page);
  expect(lowest).toEqual([...lowest].sort((a, b) => a - b));

  await sortBy(page).selectOption({label: 'Newest'});
  await expect(items(page).first()).toContainText('Fixture newest');
  expect(param(page, 'review_sort')).toBeNull();
});

test('filtering by stars shows only those reviews and leaves the average alone', async ({page}) => {
  await openReviews(page);
  const summary = reviewsSection(page).getByText(/^\d\.\d out of 5$/);
  const average = await summary.innerText();

  await filterBy(page, /^5 stars/).click();

  // The oldest review is past the first ten: the filter covers all of them.
  await expect(items(page)).toHaveCount(fixtureCount(5));
  expect(new Set(await stars(page))).toEqual(new Set([5]));
  expect(await texts(page)).toContain('Fixture oldest, five stars');
  await expect(status(page)).toContainText(`of ${fixtureCount(5)} reviews rated 5 out of 5`);
  await expect(filterBy(page, /^5 stars/)).toBeFocused();
  await expect(filterBy(page, /^All/)).toHaveText(`All (${TOTAL})`);
  await expect(summary).toHaveText(average);
});

test('a rating nobody gave explains itself and can be cleared', async ({page}) => {
  await openReviews(page);
  await filterBy(page, /^1 star/).click();

  await expect(status(page)).toContainText('No reviews rated 1 out of 5.');
  await expect(items(page)).toHaveCount(0);

  await reviewsSection(page).getByRole('link', {name: 'Clear filter'}).press('Enter');
  await expect(items(page)).toHaveCount(10);
  expect(param(page, 'review_rating')).toBeNull();
  await expect(filterBy(page, /^All/)).toBeFocused();
});

test('"Show more" adds ten, focuses the first new review and does not jump', async ({page}) => {
  await openReviews(page);
  await showMore(page).scrollIntoViewIfNeeded();
  await showMore(page).focus();
  const before = await page.evaluate(() => window.scrollY);

  await page.keyboard.press('Enter');

  await expect(items(page)).toHaveCount(20);
  await expect(items(page).nth(10)).toBeFocused();
  await expect(items(page).nth(10)).toBeInViewport();
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThan(5);
  expect(param(page, 'review_page')).toBe('2');

  await showMore(page).click();
  await expect(items(page)).toHaveCount(TOTAL);
  await expect(showMore(page)).toHaveCount(0);
});

test('a shared link shows the same list and unknown values fall back', async ({page}) => {
  const path = await openReviews(page);

  await openState(page, path, 'review_sort=highest&review_rating=4&review_page=2');
  await expect(items(page)).toHaveCount(Math.min(20, fixtureCount(4)));
  expect(new Set(await stars(page))).toEqual(new Set([4]));
  await expect(sortBy(page)).toHaveValue('highest');

  await openState(page, path, 'review_sort=oldest&review_rating=9&review_page=-1');
  await expect(items(page)).toHaveCount(10);
  await expect(sortBy(page)).toHaveValue('newest');
  await expect(items(page).first()).toContainText('Fixture newest');
});

test('the server renders the chosen list without JavaScript', async ({page, browser, baseURL}) => {
  const path = await openReviews(page);
  const context = await browser.newContext({javaScriptEnabled: false, locale: 'en-US', baseURL});
  const plain = await context.newPage();
  const response = await plain.goto(`${path}?review_rating=2`);
  const html = (await response?.text()) ?? '';
  expect(html).toContain('Fixture dated by its last edit');
  // Neither the IDs behind the labels nor the hidden reviews are sent.
  expect(html).not.toMatch(/demo-customer|demo-order|Fixture draft|gid:\/\/shopify\/Customer/);
  await context.close();
});

test('Back undoes each choice and the page never jumps to the top', async ({page}) => {
  await openReviews(page);
  await sortBy(page).scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(0);

  await sortBy(page).selectOption({label: 'Highest rating'});
  await expect(items(page).first()).toContainText('Rated 5 out of 5');
  await filterBy(page, /^3 stars/).click();
  await expect(items(page)).toHaveCount(fixtureCount(3));

  await page.goBack();
  await expect(items(page)).toHaveCount(10);
  await expect(sortBy(page)).toHaveValue('highest');
  await page.goBack();
  await expect(sortBy(page)).toHaveValue('newest');
  await expect(items(page).first()).toContainText('Fixture newest');
  // Settled first: a smooth scroll to the top passes every position on its way.
  await waitForScrollToSettle(page);
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThan(5);
});

test('changing the sort starts again at ten', async ({page}) => {
  const path = await openReviews(page);
  await openState(page, path, 'review_page=2');
  await expect(items(page)).toHaveCount(20);

  await sortBy(page).selectOption({label: 'Lowest rating'});
  await expect(items(page)).toHaveCount(10);
  expect(param(page, 'review_page')).toBeNull();
});

test('choosing a variant keeps the review list', async ({page}) => {
  const other = (p: Page) =>
    purchasePanel(p).locator('fieldset input[type="radio"]:not(:checked):not(:disabled)');
  const path = await findReviewedProduct(page, true, async (p) => (await other(p).count()) > 0);
  test.skip(!path, 'No reviewed product has a second option value');

  await openState(page, path ?? '', 'review_sort=lowest&review_page=2');
  await expect(items(page)).toHaveCount(20);
  const variant = purchasePanel(page);
  const before = await variant.getAttribute('data-selected-variant-id');

  // The radio is visually hidden inside its label: click the label, as a shopper does.
  await other(page).first().locator('xpath=ancestor::label[1]').click();

  await expect(variant).not.toHaveAttribute('data-selected-variant-id', before ?? '');
  await expect.poll(() => param(page, 'review_sort')).toBe('lowest');
  expect(param(page, 'review_page')).toBe('2');
  await expect(items(page)).toHaveCount(20);
});

test('demo reviews are labelled as examples, real ones as verified', async ({page}) => {
  await openReviews(page);
  await expect(items(page).filter({hasText: 'Fixture newest'})).toContainText(/Example review/i);
  await expect(items(page).filter({hasText: 'Fixture newest'})).not.toContainText(/Verified buyer/i);
  await expect(items(page).filter({hasText: 'Fixture tie A'})).toContainText(/Verified buyer/i);
});

for (const [locale, sort, filter, example] of [
  ['pt-PT', 'Ordenar por', 'Filtrar por avaliação', /Avaliação de exemplo/i],
  ['fr-FR', 'Trier par', 'Filtrer par note', /Avis d’exemple/i],
] as const) {
  test(`the review controls are translated (${locale})`, async ({page, browser, baseURL}) => {
    const path = await openReviews(page);
    const context = await browser.newContext({locale, baseURL});
    const translated = await context.newPage();
    await translated.goto(path);
    await waitForProductPage(translated);
    const section = reviewsSection(translated);
    await expect(section.getByRole('combobox', {name: sort})).toBeVisible();
    await expect(section.getByRole('group', {name: filter})).toBeVisible();
    await expect(section.getByRole('listitem').first()).toContainText(example);
    await context.close();
  });
}

for (const [name, viewport] of [
  ['phone', {width: 375, height: 812}],
  ['desktop', {width: 1280, height: 900}],
] as const) {
  test(`the controls fit and are accessible on a ${name}`, async ({page}) => {
    await page.setViewportSize(viewport);
    const path = await openReviews(page);

    await expectTouchTarget(sortBy(page));
    await expectTouchTarget(showMore(page));
    for (const option of await filterBy(page, /./).all()) await expectTouchTarget(option);
    expect(await seriousViolations(page, ['#reviews'])).toEqual([]);

    await openState(page, path, 'review_rating=1');
    await expectTouchTarget(reviewsSection(page).getByRole('link', {name: 'Clear filter'}));
    expect(await seriousViolations(page, ['#reviews'])).toEqual([]);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
