# Product increment: Iteration 4

Jeweliette runs on Shopify, but most of what a shopper sees and uses is code written by the team in this repository. This page separates the two and gives measured figures that can be reproduced.

The increment is the change between the tags `iter-3` (`9f55790`, 2026-12-02 11:58 UTC) and `iter-4`. Because `iter-4` is created after this documentation is merged, the figures below are measured at `7985a67` (merge of PR #209, 2026-12-18), the last code change before it.

## Stories in the increment

PRs merged between `iter-3` and `7985a67`:

| PR | Story | Merged |
| --- | --- | --- |
| #194 | US-076 Trending page | 2026-12-02 |
| #195 | US-077 Care instructions | 2026-12-03 |
| #196 | Iteration 3 AI log and documentation | 2026-12-03 |
| #198 | US-079 Redesigned product page | 2026-12-12 |
| #199 | US-015 Product pages open quickly with a 3D model | 2026-12-16 |
| #200 | US-014 Touch rotation and pinch zoom on the 3D model | 2026-12-16 |
| #203, #205 | US-072 Chatbot: products (#205 is a follow-up fix) | 2026-12-16, 2026-12-17 |
| #206 | US-073 Chatbot: policies and orders; US-074 Message to the team | 2026-12-17 |
| #202 | US-061 Sort and filter reviews | 2026-12-17 |
| #204 | US-012 3D model follows the selected metal | 2026-12-18 |
| #207 | US-080 Interactive homepage hero | 2026-12-18 |
| #208 | US-016 "3D" marker on product cards | 2026-12-18 |
| #209 | US-063 Store feedback | 2026-12-18 |

US-076 and US-077 are described as Iteration 3 work in the Iteration 3 documents, but they were merged after the `iter-3` tag, so their code is part of this increment. The planned iteration of each story is the `Iteration` field of the GitHub Project, which could not be read for this update (not recorded). Test and acceptance evidence per story: [verification.md](./verification.md).

## What Shopify provides and what we built

Shopify provides the commerce platform and its data. The storefront is a custom Hydrogen (React Router) application. The "we built" column lists code in this repository, and each file named was checked to exist on `main`.

| Capability | Shopify provides (platform or configuration) | We built (code in this repository) |
| --- | --- | --- |
| Catalog and navigation | Product and collection data, Storefront API search, menus | Collection listing with filters and sort (`app/lib/search.ts`, `catalog-sort.ts`, `components/collections/`), Trending page (`lib/trending.ts`, US-076), product badges |
| Product page | Product, variant and media data | Redesigned page (US-079): image layout and order rules (`lib/product-page/media.ts`), thumbnail rail, hover zoom and zoom dialog (`ProductMediaGallery.tsx`, `ProductZoomViewer.tsx`, `lib/product-page/zoom.ts`), option kinds and material thumbnails (`option-kind.ts`, `material-thumb.ts`), compact purchase bar (`CompactPurchaseBar.tsx`), product description sanitised on the server (`lib/safe-html.ts`, `SafeNodes.tsx`) |
| 3D models | Hosting of `Model3d` media | Integration of `@google/model-viewer` (`Product3dViewer.tsx`): loading on demand (US-015), touch rotation and pinch zoom (US-014), metal tone mapping (`lib/model3d-color.ts`, US-012), card marker (`lib/model3d.ts`, US-016), fallback to the image gallery |
| Camera try-on and fitting room | Overlay image in a product metafield | Face-landmark try-on with MediaPipe (`lib/try-on/`, `components/try-on/`), photo fallback, QR code on computers, fitting room "look" (`lib/fitting-room.ts`, `components/fitting-room/`), stored in customer metafields (`lib/profile/`) |
| Personalisation | Metafields; a service product variant for the charge | Gem colour and engraving dialog (`PersonalizeDialog.tsx`), server-side validation (`lib/customization.server.ts`), charge added as a child cart line (`lib/personalization-addon*.ts`) |
| Preferences, allergens and suggestions | Customer metafields | Preference profile with export and delete (`lib/profile/`), allergen matching and the add-to-bag confirmation (`lib/allergens.ts`, `AddToBagGuard.tsx`), recommendation engine (`lib/recommendation/`) |
| Cart and checkout | Cart API, hosted checkout, discount codes | Cart drawer and cart page, same-origin redirect check (`lib/redirect.ts`) |
| Accounts | Customer Account API; Google sign-in (Shopify configuration) | Account pages, order rating screens, preference pages |
| Ratings and reviews | Metaobject storage and the admin screens | Eligibility by delivered order (`lib/ratings/delivery.ts`, `order-eligibility.server.ts`), private rating and comment stores on metaobjects through the Admin API (`rating-store.server.ts`, `comment-store.server.ts`), comments held "in review" until published in the admin, cached public review loader (`product-reviews.server.ts`), sort, filter and paging from the URL (`review-listing.ts`, US-061), demo reviews labelled as examples (`demo-reviews.ts`) |
| Care instructions | Metaobjects and metafields | Care model, approval and fallback rules (`lib/care/`), `care:sync` script (US-077) |
| Journal | Blogs and articles | Article layout blocks, safe HTML rendering, image slots, `blog:sync`, `blog:images`, `blog:checklist` |
| Chatbot and support | Storefront API (products, policies), metaobjects; Gemini API (Google) | Intent detection, question terms and matching, product retrieval, grounded prompt and answer validation, fallback without a key (`lib/chat/`, `/api/chat`, US-072/073); messages to the team (`lib/support/`, `/api/support-messages`, US-074) |
| Store feedback | Metaobject storage (definition created by hand in the admin) | `/feedback` page that works with and without JavaScript, validation, honeypot, cooldown, random neutral handle (`lib/feedback/`, US-063), shared private metaobject create (`lib/ratings/private-entry.server.ts`) |
| Homepage | Menus, collections, products | Hero slideshow with pause, swipe, reduced-motion and no-JavaScript versions; scroll-driven story banner (`HeroEnhancer.tsx`, `ProductSlideshow.tsx`, US-080) |
| Languages | Translated catalog content | EN/PT/FR dictionaries (`lib/messages/`), locale negotiation (`lib/i18n.ts`), price, date and list formatting, lint rules that reject untranslated UI text |
| Accessibility | none | 44px touch targets, focus handling, keyboard support, axe scans in E2E (`@axe-core/playwright`) |
| Hosting | Oxygen runtime and deployments | Worker entry (`server.ts`), response headers and session cookie (`lib/response.server.ts`, `lib/session.ts`), same-origin checks for writes (`lib/request-origin.server.ts`) |
| Content scripts | Admin API | 10 local Node scripts (`scripts/`): dry run by default, Shopify writes only with `--write` after explicit approval |
| Tests and CI | none | Vitest unit and component tests, Playwright E2E tests, GitHub Actions ([cicd.md](./cicd.md)) |

## Measured figures

| Measure | At `iter-3` | At `7985a67` | How it was computed |
| --- | --- | --- | --- |
| Application code (`app/` and `server.ts`), lines of text | 27,694 | 36,252 | Lines of tracked text files (`git show <ref>:<file>`, newlines counted), images, models and SVG excluded; sum of `app/components`, `app/lib`, `app/routes`, `app/graphql`, `app/styles`, `app/root.tsx` and `server.ts` |
| of which `app/components` / `app/lib` / `app/routes` | 9,109 / 11,815 / 5,589 | 12,660 / 15,783 / 6,206 | as above |
| Test code (`tests/`), lines of text | 28,801 | 41,466 | as above for `tests/unit`, `tests/components`, `tests/e2e`, `tests/staging` |
| Scripts / docs / content, lines of text | 904 / 4,020 / 1,758 | 2,089 / 6,015 / 4,511 | as above |
| Route files / of which JSON endpoints (`api.*`) | 40 / 8 | 44 / 10 | `git ls-tree -r --name-only <ref> app/routes` |
| Scripts | 4 | 10 | `git ls-tree -r --name-only <ref> scripts` |
| Vitest tests (unit + component) | 1,644 in 152 files | 2,388 in 189 files | CI "Tests" runs 46876534344 (`9f55790`) and 50260302876 (`7985a67`), job `test` summary |
| of which unit / component | not measured | 1,645 in 106 files / 743 in 83 files | Local `npx vitest run --reporter=json` on `7985a67` (2,388 of 2,388 passed); split by `.test.ts` (unit project) and `.test.tsx` (component project) |
| Playwright E2E tests | 120 (100 passed, 20 skipped in CI) | 208 in 33 spec files | `npx playwright test --list`; CI job `e2e` summaries of the same runs |
| E2E result in CI on mock.shop | 100 passed, 20 skipped | 179 passed, 27 skipped, 2 flaky | same runs ([cicd.md](./cicd.md#limits) explains the skips) |
| Coverage thresholds enforced in CI | 85% | 85% | `vitest.config.ts` (statements, branches, functions, lines) |

Change between `iter-3` and `7985a67` (`git diff --shortstat iter-3 7985a67 -- <dir>`):

| Directory | Files changed | Lines added | Lines removed |
| --- | --- | --- | --- |
| `app/` | 95 | 9,589 | 1,031 |
| `tests/` | 91 | 13,423 | 758 |
| `scripts/` | 7 | 1,324 | 139 |
| `docs/` | 18 | 2,146 | 150 |
| `content/` | 17 | 2,753 | 0 |

Activity:

| Measure | Iteration 4 (`iter-3..7985a67`) | Whole project (`origin/main`) | How it was computed |
| --- | --- | --- | --- |
| Commits | 118 (98 non-merge) | 502 (389 non-merge) | `git rev-list --count [--no-merges] <range>` |
| Non-merge commits by author | tiagoanoliveira 52, Beatriz Oziel de Lima 28, Pedro Castro 10, matilde-sousa 8 | see `git shortlog` | `git shortlog -sn --no-merges iter-3..7985a67`. 36 of these are US-079 commits counted three times: 12 pushed to `main`, their 12 reverts, and the 12 re-applied in PR #198 ([repo-health.md](./repo-health.md)) |
| Merged PRs | 14 | 74 (of 76 opened) | `gh pr list --state all`, merged after the `iter-3` commit time |
| Growth since the Hydrogen scaffold | none | `app/`: +32,118 / −3,544 lines | `git diff --shortstat 42469ff origin/main -- app` (`42469ff`, 2026-10-15, added the scaffold with 68 `app/` files) |

Lines of text include blank lines and comments. They show the size of the custom work, not its quality.

## Engineering problems solved in code

These are taken from the git history and the docs.

- **Scroll position when going Back.** Changing the review sort or filter updates the URL. Going back no longer jumps to the top of the product page (`0224a33`, US-061).
- **E2E without a writable store.** A build-time fixture, switched on only by `playwright.config.ts` (`REVIEWS_FIXTURE_FLAG`), replaces the review and feedback stores. E2E tests can then assert reviews and feedback while nothing reaches Shopify ([testing.md](../../testing.md#review-and-feedback-fixture)).
- **One create path for private entries.** Ratings, store feedback and support messages share one private metaobject create (`547b9c1`, `lib/ratings/private-entry.server.ts`). Feedback entries get a random handle, so the message text never becomes a URL (`3f0d8b6`).
- **Admin API limits and caching.** The demo review scripts back off when Shopify returns `THROTTLED` (`scripts/demo-review-script.ts`). Public reviews are cached for 60 s (`lib/ratings/product-reviews.server.ts`), and chatbot product retrieval uses short caching (`lib/chat/retrieval.server.ts`).
- **Controlled content writes.** The blog, care and demo-review scripts are dry runs by default and create content unpublished, unapproved or labelled as demo. They write only with `--write` after approval.
- **Untrusted HTML.** Product descriptions are parsed against an allow list on the server. The page renders the result as nodes and never as raw HTML, which also removed about 3 KB of client JavaScript ([product-page.md](../../product-page.md)).
- **Performance budgets.** The US-079 redesign was measured against the previous page for LCP, CLS, TBT, JavaScript and image bytes, and met its budgets in a local lab run, except the JavaScript target (+9.1 KB against +5 KB, within the +10 KB ceiling) ([product-page.md](../../product-page.md#budgets-and-measurements)). Staging measurements are not recorded.
- **Private data access.** A read-only check of the hand-made `store_feedback` definition found Storefront access switched on, which would have exposed feedback through the public token. It was switched off and the check repeated ([feedback.md](../../feedback.md)).
