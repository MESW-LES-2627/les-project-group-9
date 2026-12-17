import {expect, test} from '@playwright/test';
import {productLinks} from './support/catalog';
import {findReviewedProduct} from './support/reviews';

// US-060. Playwright's build has fixed reviews (docs/testing.md → Review
// fixture); sorting and filtering are in review-sort-filter.spec.ts. The states
// and texts are covered by tests/components/product/ProductReviews.test.tsx and
// the data by tests/unit/product-reviews.test.ts. No product names or prices
// asserted.

// Finding a product can visit several pages, each behind the image gate.
test.describe.configure({timeout: 90_000});

const STATES = [
  'Reviews are not available at the moment.',
  "We couldn't load the reviews right now. Please try again later.",
  'No reviews yet. Bought this piece? Rate it from your orders once it has been delivered.',
];

test('the product page has a reviews section', async ({page}) => {
  const href = (await productLinks(page))[0];
  test.skip(!href, 'The catalog has no products');
  await page.goto(href);

  const section = page.getByRole('region', {name: 'Reviews'});
  await expect(section).toBeVisible();
  await expect(section.getByRole('heading', {level: 2, name: 'Reviews'})).toBeVisible();
  await expect(page.getByText('Loading reviews…')).toHaveCount(0);

  // One of the known states, or a summary with an average out of 5.
  const text = (await section.textContent()) ?? '';
  expect(STATES.some((state) => text.includes(state)) || /out of 5/.test(text)).toBe(true);
});

test('the invitation links to the orders page when a product has no reviews', async ({page}) => {
  // The fixture decides which products have reviews, so finding none is a broken fixture.
  const href = await findReviewedProduct(page, false);
  expect(href, 'The fixture gave reviews to every product checked').not.toBeNull();

  const link = page.getByRole('region', {name: 'Reviews'}).getByRole('link', {name: 'Go to my orders'});
  await expect(link).toHaveAttribute('href', '/account/orders');
});
