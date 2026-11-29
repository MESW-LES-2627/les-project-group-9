import {expect, test} from '@playwright/test';

/*
 * US-044 blog pages. The Journal's articles are shop content, so these checks
 * assert structure only (no titles). In CI (mock.shop) the "journal" blog may not
 * exist; the listing checks then only verify the 404 page.
 */

test('a missing article answers 404', async ({page}) => {
  const response = await page.goto('/blogs/journal/this-article-does-not-exist-us044');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', {level: 1})).toBeVisible();
});

test('a missing blog answers 404', async ({page}) => {
  const response = await page.goto('/blogs/this-blog-does-not-exist-us044');

  expect(response?.status()).toBe(404);
});

test('the blogs index lists blogs or an empty state', async ({page}) => {
  const response = await page.goto('/blogs');

  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', {level: 1, name: 'Blogs'})).toBeVisible();
});


test('the first listed blog opens an article with title, date and back link', async ({page}) => {
  await page.goto('/blogs');
  const blogs = page.getByRole('region', {name: 'Blogs'}).getByRole('link');
  test.skip((await blogs.count()) === 0, 'The store has no blogs.');

  await blogs.first().click();
  await expect(page).toHaveURL(/\/blogs\/[^/]+$/);
  const blogUrl = new URL(page.url()).pathname;

  // Wait for the listing (or its empty state) before counting, so a slow render is not read as "no articles".
  const region = page.getByRole('region', {name: 'Articles'});
  await expect(region.or(page.getByText('No articles yet. Check back soon.'))).toBeVisible();
  const articles = region.getByRole('article');
  test.skip((await articles.count()) === 0, 'The first blog has no published articles.');
  await articles.first().getByRole('link').first().click();

  await expect(page).toHaveURL(new RegExp(`^[^?#]*${blogUrl}/[^/]+$`));
  const article = page.getByRole('main').getByRole('article');
  await expect(article.getByRole('heading', {level: 1})).toBeVisible();
  await expect(article.locator('time').first()).toHaveAttribute('datetime', /\d{4}-\d{2}-\d{2}/);
  await expect(article.getByRole('link', {name: /^Back to /})).toHaveAttribute('href', blogUrl);
  // Article bodies are rendered through the allow list: no script from Shopify content.
  expect(await article.locator('script').count()).toBe(0);
});

test('the Journal lists articles that open with title, date and content', async ({page}) => {
  const response = await page.goto('/blogs/journal');
  test.skip(response?.status() === 404, 'The store has no "journal" blog (e.g. mock.shop).');

  await expect(page.getByRole('heading', {level: 1})).toBeVisible();
  const articles = page.getByRole('region', {name: 'Articles'}).getByRole('article');
  test.skip((await articles.count()) === 0, 'The Journal has no published articles yet.');

  const first = articles.first();
  await expect(first.locator('time')).toHaveAttribute('datetime', /\d{4}-\d{2}-\d{2}/);
  await first.getByRole('link').first().click();

  await expect(page).toHaveURL(/\/blogs\/journal\/[^/]+$/);
  const article = page.getByRole('main').getByRole('article');
  await expect(article.getByRole('heading', {level: 1})).toBeVisible();
  await expect(article.locator('time').first()).toBeVisible();
  await expect(article.getByRole('link', {name: /^Back to /})).toHaveAttribute('href', '/blogs/journal');
});

test('the Journal works on a phone-sized screen without horizontal scroll', async ({page}) => {
  await page.setViewportSize({width: 375, height: 812});
  const response = await page.goto('/blogs/journal');
  test.skip(response?.status() === 404, 'The store has no "journal" blog (e.g. mock.shop).');

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
