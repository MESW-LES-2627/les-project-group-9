import {expect, test, type Browser, type Page} from '@playwright/test';
import {en} from '../../app/lib/messages/en';
import {fr} from '../../app/lib/messages/fr';
import {pt} from '../../app/lib/messages/pt';
import {E2E_FEEDBACK_FAILURE, E2E_FEEDBACK_HANDLE_TAKEN_ONCE} from './fixtures/feedback-data';
import {seriousViolations} from './support/a11y';
import {sendForm} from './support/api';
import {expectTouchTarget} from './support/layout';

// US-063 store feedback, on the build that Playwright serves: the real page
// and action run, and the feedback store's Admin client is the fixture
// (docs/testing.md → Review and feedback fixture), so nothing reaches Shopify.

const HONEYPOT = 'jw_ref_code';

const messageField = (page: Page) =>
  page.getByRole('textbox', {name: en['feedback.message']});
const emailField = (page: Page) =>
  page.getByRole('textbox', {name: en['feedback.email']});
const sendButton = (page: Page) =>
  page.getByRole('button', {name: en['feedback.send']});
const confirmation = (page: Page) => page.getByRole('status').filter({hasText: en['feedback.sentTitle']});

/** Opens the page and waits until the client router has hydrated it. */
async function openFeedback(page: Page) {
  await page.goto('/feedback');
  await page.waitForFunction(() => {
    const modules = (window as unknown as {__reactRouterRouteModules?: Record<string, unknown>})
      .__reactRouterRouteModules;
    return Boolean(modules?.['routes/feedback']);
  });
}

/** Counts form posts to `/feedback` (`/feedback.data` once hydrated). */
function countPosts(page: Page) {
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname.startsWith('/feedback')) {
      posts.push(request.url());
    }
  });
  return posts;
}

async function send(page: Page, message: string) {
  await messageField(page).fill(message);
  await sendButton(page).click();
}

async function noJsPage(browser: Browser, baseURL: string | undefined) {
  const context = await browser.newContext({javaScriptEnabled: false, locale: 'en-US', baseURL});
  return {context, page: await context.newPage()};
}

test('the footer links to the feedback page on every page', async ({page}) => {
  await page.goto('/');
  const link = page.getByRole('contentinfo').getByRole('link', {name: en['footer.feedback']});
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/feedback$/);
  await expect(page.getByRole('heading', {level: 1, name: en['feedback.title']})).toBeVisible();
  await expect(page).toHaveTitle(new RegExp(en['feedback.title']));
});

test('AC1: sent feedback is confirmed once and a reload does not resend it', async ({page}) => {
  await openFeedback(page);
  const posts = countPosts(page);
  await emailField(page).fill('shopper@example.com');
  await send(page, 'The size guide could be easier to find.');

  await expect(confirmation(page)).toBeVisible();
  await expect(confirmation(page)).toBeFocused();
  expect(posts).toHaveLength(1);

  await page.reload();
  await expect(messageField(page)).toBeVisible();
  await expect(messageField(page)).toHaveValue('');
  await expect(confirmation(page)).toHaveCount(0);
  expect(posts).toHaveLength(1);

  await page.goto('/feedback');
  await expect(messageField(page)).toBeVisible();
});

for (const [label, text] of [
  ['empty', ''],
  ['whitespace-only', '   \n\t  '],
] as const) {
  test(`AC2: an ${label} message shows a message and is not sent`, async ({page}) => {
    await openFeedback(page);
    const posts = countPosts(page);
    await send(page, text);

    const alert = page.getByRole('alert').filter({hasText: en['feedback.error.empty_message']});
    await expect(alert).toBeVisible();
    await expect(messageField(page)).toBeFocused();
    await expect(messageField(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(messageField(page)).toHaveValue(text);
    const describedBy = await messageField(page).getAttribute('aria-describedby');
    expect(describedBy).toContain(await alert.getAttribute('id'));
    expect(posts).toHaveLength(0);
  });
}

test('a failed save keeps the text and lets the shopper try again', async ({page}) => {
  await openFeedback(page);
  const text = `Please stock more rings ${E2E_FEEDBACK_FAILURE}`;
  await send(page, text);

  await expect(page.getByRole('alert')).toHaveText(en['feedback.error.unavailable']);
  await expect(page.getByRole('alert')).toBeFocused();
  await expect(messageField(page)).toHaveValue(text);
  await expect(sendButton(page)).toBeEnabled();

  await send(page, 'Please stock more rings');
  await expect(confirmation(page)).toBeVisible();
});

test('a taken handle is retried once with a new one and the shopper sees no difference', async ({page}) => {
  await openFeedback(page);
  const posts = countPosts(page);
  // Unique per run, so a reused preview server cannot have seen it.
  await send(page, `Nice shop ${E2E_FEEDBACK_HANDLE_TAKEN_ONCE} ${Date.now()}`);
  await expect(confirmation(page)).toBeVisible();
  expect(posts).toHaveLength(1);
});

test('a session that sent 5 times in an hour is asked to wait (429)', async ({page}) => {
  await openFeedback(page);
  for (let sent = 0; sent < 5; sent++) {
    await send(page, `Feedback number ${sent + 1}`);
    await expect(confirmation(page)).toBeVisible();
    await page.getByRole('link', {name: en['feedback.sendMore']}).click();
    await expect(messageField(page)).toBeVisible();
  }
  await send(page, 'One more');
  await expect(page.getByRole('alert')).toHaveText(en['feedback.error.too_many_requests']);
  await expect(messageField(page)).toHaveValue('One more');
});

test('a filled honeypot gets the normal confirmation', async ({page}) => {
  await openFeedback(page);
  const honeypot = page.locator(`[name="${HONEYPOT}"]`);
  await expect(honeypot).toHaveAttribute('tabindex', '-1');
  await expect(honeypot).toHaveAttribute('autocomplete', 'off');
  await honeypot.evaluate((input: HTMLInputElement) => {
    input.value = 'https://spam.example';
  });
  await send(page, 'Buy cheap watches');
  await expect(confirmation(page)).toBeVisible();
});

test('the endpoint rejects cross-site posts and other methods', async ({playwright, baseURL}) => {
  const form = {message: 'Hello'};
  // A foreign Origin is refused by React Router's own action check (400)
  // before the route runs; the route's same-origin check refuses the rest (403).
  expect(
    await sendForm(playwright, baseURL, '/feedback', form, {
      headers: {Origin: 'https://evil.example'},
    }),
  ).toBe(400);
  expect(await sendForm(playwright, baseURL, '/feedback', form)).toBe(403);
  expect(
    await sendForm(playwright, baseURL, '/feedback', form, {
      headers: {'Sec-Fetch-Site': 'cross-site'},
    }),
  ).toBe(403);
  expect(await sendForm(playwright, baseURL, '/feedback', form, {method: 'PUT'})).toBe(405);
});

test('without JavaScript: an empty message is refused with focus, then a real one is sent', async ({
  browser,
  baseURL,
}) => {
  const {context, page} = await noJsPage(browser, baseURL);
  try {
    await page.goto('/feedback');
    await messageField(page).fill('   ');
    await emailField(page).fill('shopper@example.com');
    await sendButton(page).click();

    await expect(page.getByRole('alert')).toHaveText(en['feedback.error.empty_message']);
    await expect(messageField(page)).toBeFocused();
    await expect(messageField(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(messageField(page)).toHaveValue('   ');
    await expect(emailField(page)).toHaveValue('shopper@example.com');

    await send(page, 'Works without scripts too.');
    await expect(confirmation(page)).toBeVisible();
    await expect(confirmation(page)).toBeFocused();
    await expect(page).toHaveURL(/\/feedback$/);
  } finally {
    await context.close();
  }
});

test('without JavaScript: a failed save keeps the text', async ({browser, baseURL}) => {
  const {context, page} = await noJsPage(browser, baseURL);
  try {
    await page.goto('/feedback');
    const text = `Lovely shop ${E2E_FEEDBACK_FAILURE}`;
    await send(page, text);
    await expect(page.getByRole('alert')).toHaveText(en['feedback.error.unavailable']);
    await expect(messageField(page)).toHaveValue(text);
  } finally {
    await context.close();
  }
});

for (const [locale, messages] of [
  ['pt-PT', pt],
  ['fr-FR', fr],
] as const) {
  test.describe(`in ${locale}`, () => {
    test.use({locale});

    test('the footer link, the page and the empty-message error are translated', async ({page}) => {
      await page.goto('/');
      await page.getByRole('contentinfo').getByRole('link', {name: messages['footer.feedback']}).click();
      await expect(page.getByRole('heading', {level: 1, name: messages['feedback.title']})).toBeVisible();
      await page.waitForFunction(() =>
        Boolean(
          (window as unknown as {__reactRouterRouteModules?: Record<string, unknown>})
            .__reactRouterRouteModules?.['routes/feedback'],
        ),
      );
      await page.getByRole('button', {name: messages['feedback.send']}).click();
      await expect(page.getByRole('alert')).toHaveText(messages['feedback.error.empty_message']);
      await expect(
        page.getByRole('main').getByRole('link', {name: messages['policy.privacy']}),
      ).toBeVisible();
    });
  });
}

for (const [label, viewport] of [
  ['phone', {width: 375, height: 812}],
  ['desktop', {width: 1280, height: 900}],
] as const) {
  test(`${label}: no serious axe violations, 44px targets and no sideways scroll`, async ({page}) => {
    await page.setViewportSize(viewport);
    await openFeedback(page);
    expect(await seriousViolations(page, ['main'])).toEqual([]);

    await expectTouchTarget(sendButton(page));
    await expectTouchTarget(emailField(page));
    await expectTouchTarget(page.getByRole('contentinfo').getByRole('link', {name: en['footer.feedback']}));

    await sendButton(page).click();
    await expect(page.getByRole('alert')).toHaveText(en['feedback.error.empty_message']);
    expect(await seriousViolations(page, ['main'])).toEqual([]);

    await send(page, 'Clear and simple checkout.');
    await expect(confirmation(page)).toBeVisible();
    expect(await seriousViolations(page, ['main'])).toEqual([]);
    await expectTouchTarget(page.getByRole('link', {name: en['feedback.sendMore']}));

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
