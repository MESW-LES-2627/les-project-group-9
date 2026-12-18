# Product increment: Iteration 4

Jeweliette is a custom storefront built on Shopify. Shopify supplies the commerce platform: catalog data, cart, checkout, customer accounts, content storage and hosting. The team wrote the storefront itself: 86.9% of the lines in `app/` and `server.ts` were written by the team after the Hydrogen scaffold.

The increment runs from tag `iter-3` (`ddafee1`, 2026-12-03 16:13 UTC) to `7985a67` (merge of PR #209, 2026-12-18), the last code change before `iter-4`.

## Delivered in Iteration 4

| Story | PR | Merged | What the shopper or admin gets |
| --- | --- | --- | --- |
| US-079 Redesigned product page | #198 | 2026-12-12 | Scroll-following image layout, thumbnail rail, hover and dialog zoom, material thumbnails, compact purchase bar, clearer detail sections |
| US-015 Fast product pages with a 3D model | #199 | 2026-12-16 | The page shows photo, name and price first; the 3D viewer loads on demand with a loading indicator |
| US-014 Touch control of the 3D model | #200 | 2026-12-16 | One-finger rotation and pinch zoom; the mouse wheel keeps scrolling the page |
| US-072 Chatbot: products | #203, #205 | 2026-12-16, 2026-12-17 | Answers about the catalog with linked product cards, grounded in Shopify data |
| US-073 Chatbot: policies and orders | #206 | 2026-12-17 | Answers from the store policies and size guide; asks guests to sign in for orders |
| US-074 Message to the team | #206 | 2026-12-17 | A message form in the chat, saved privately in Shopify, with a reply-time confirmation |
| US-061 Sort and filter reviews | #202 | 2026-12-17 | Newest, highest and lowest; filter by stars; paging; state kept in the URL |
| US-012 3D model follows the metal | #204 | 2026-12-18 | The model takes the selected metal tone; unsupported colours show a message |
| US-080 Interactive homepage hero | #207 | 2026-12-18 | Hero slideshow with pause, swipe, reduced-motion and no-JavaScript versions; scroll-driven story banner |
| US-016 "3D" marker | #208 | 2026-12-18 | Product cards mark pieces that have a 3D model |
| US-063 Store feedback | #209 | 2026-12-18 | A `/feedback` page that saves private entries for the team to triage in Shopify |

Acceptance evidence per story: [verification.md](./verification.md).

## What Shopify provides and what we built

The "we built" column lists code in this repository. Each file named was checked on `main`.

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
| Content scripts | Admin API | 7 `npm run` content commands (`scripts/`): those that write to Shopify are dry runs by default and write only with `--write` after explicit approval |
| Tests and CI | none | Vitest unit and component tests, Playwright E2E tests, GitHub Actions ([cicd.md](./cicd.md)) |

## How much is custom code

| Measure | Value | How it was computed |
| --- | --- | --- |
| Lines in `app/` and `server.ts` written after the scaffold | 31,630 of 36,380 (86.9%) | `git blame --porcelain 7985a67` on every text file in `app/` and `server.ts`; lines attributed to the scaffold commit `42469ff` (2026-10-15) are 4,750 |
| Application files | 278 text files in `app/` and `server.ts` (the scaffold added 68 to `app/`) | `git ls-tree -r 7985a67` |
| Routes | 44 route files, of which 10 are JSON endpoints (`api.*`) | `git ls-tree -r --name-only 7985a67 app/routes` |
| Domain modules | 124 files in `app/lib` (15,783 lines): recommendation engine, try-on geometry, ratings, chat, care, blog, feedback, product-page rules | as above |
| Shopify integrations written by the team | Storefront API (queries and fragments), Customer Account API, Admin API (private metaobject stores, content scripts), Gemini API (chatbot) | `app/graphql/`, `app/lib/ratings/admin-client.server.ts`, `app/lib/chat/llm.server.ts` |
| Content commands | 7 `npm run` commands (blog, care and demo-review scripts) built from 10 files in `scripts/`; each command that writes to Shopify is a dry run by default | `package.json`, `git ls-tree -r --name-only 7985a67 scripts` |
| Tests | 2,388 Vitest tests (1,645 unit, 743 component) and 208 Playwright tests; 41,466 lines of test code, more than the 36,252 lines of application code | see below |

## Growth in Iteration 4, compared with Iteration 3

Both iterations are measured the same way, between tags: Iteration 3 is `iter-2` (`744ea0e`) to `iter-3` (`ddafee1`), and Iteration 4 is `iter-3` to `7985a67`.

| Measure | `iter-2` | `iter-3` | `7985a67` | Iteration 3 change | Iteration 4 change |
| --- | --- | --- | --- | --- | --- |
| Application code, lines (`app/`, `server.ts`) | 23,409 | 29,044 | 36,252 | +5,635 | **+7,208** |
| Playwright E2E tests | 103 | 131 | 208 | +28 | **+77** |
| E2E tests that pass in CI | 91 | 106 | 179 | +15 | **+73** |
| E2E spec files | 20 | 26 | 33 | +6 | +7 |
| Vitest tests (unit + component) | 1,098 | 1,755 | 2,388 | +657 | +633 |
| Line coverage in CI | 72.88% | 93.25% | 94.30% | | +1.05 points |
| Route files / JSON endpoints | 40 / 8 | 41 / 8 | 44 / 10 | +1 / 0 | +3 / +2 |
| Files in `scripts/` | 0 | 6 | 10 | +6 | +4 |
| Documentation (`docs/`, Markdown files / lines) | 22 / 3,110 | 29 / 4,425 | 35 / 6,015 | +7 / +1,315 | +6 / **+1,590** |
| Merged PRs | | | | 15 | 11 |
| Commits (non-merge) | | | | | 97 (80) |

How each row was computed:
- **Lines:** newlines in the tracked text files at each ref (`git show <ref>:<file>`), images and models excluded.
- **Vitest, E2E and coverage:** the "Tests" runs on `main` at each tag: 44761256649 (`744ea0e`), 47148017914 (`ddafee1`) and 50260302876 (`7985a67`). E2E total is passed + skipped + flaky from the `e2e` job; Vitest and coverage come from the `test` job summary.
- **Unit and component split:** a local `npx vitest run --reporter=json` on `7985a67`.
- **Spec files, routes, scripts and docs:** `git ls-tree` at each ref.
- **PRs:** merge commit inside the range.
- **Commits:** `git rev-list --count [--no-merges] iter-3..7985a67`.

Files changed in Iteration 4 (`git diff --shortstat iter-3 7985a67 -- <dir>`):

| Directory | Files | Lines added | Lines removed |
| --- | --- | --- | --- |
| `app/` | 82 | 8,133 | 925 |
| `tests/` | 79 | 11,080 | 761 |
| `scripts/` | 4 | 724 | 0 |
| `docs/` | 13 | 1,698 | 108 |
| `content/` | 10 | 2,591 | 0 |

## Engineering delivered in code

Each item is from the git history and the docs.

- **Product page layout engine (US-079).** Pure rules order the images and place them in rows by their measured proportions, so no cell is ever empty (`lib/product-page/media.ts`). The rules also detect option kinds and pick material thumbnails from variant images (`option-kind.ts`, `material-thumb.ts`). Hover zoom pans a 2000px rendition loaded on first hover (`zoom.ts`).
- **Performance budgets.** US-079 was measured against the previous page in a lab run of 5 cold loads per product and profile. It met the LCP, CLS, TBT, image-byte and scroll budgets, and stayed within the JavaScript ceiling ([product-page.md](../../product-page.md#budgets-and-measurements)). Parsing product descriptions on the server saves about 3 KB of client JavaScript.
- **3D integration.** `@google/model-viewer` is loaded on demand, maps each metal option to a material tone (`lib/model3d-color.ts`), keeps wheel scrolling for the page while enabling touch zoom, and falls back to the gallery when a model fails.
- **Grounded chatbot.** It detects the intent and question terms, ranks products locally, retrieves them from the Storefront API with short caching, and calls Gemini with a strict JSON schema. Only product handles from the retrieved set are kept, and a deterministic fallback answers without a key (`lib/chat/`, [chatbot.md](../../chatbot.md)).
- **Private storage on metaobjects.** Ratings, review comments, support messages and store feedback share one Admin API create path (`547b9c1`, `lib/ratings/private-entry.server.ts`). Feedback entries get a random neutral handle, so the message never becomes a URL (`3f0d8b6`).
- **Review listing.** Sort, filter and paging are rendered on the server from the URL, and the scroll position is kept when going Back (`0224a33`).
- **E2E without writes to a store.** A build-time fixture, enabled only by `playwright.config.ts`, replaces the review and feedback stores, so E2E tests check these flows end to end and nothing reaches Shopify ([testing.md](../../testing.md#review-and-feedback-fixture)).
- **Content scripts with approval gates.** The demo-review scripts read the approved texts from versioned files (`content/reviews/`), plan with a dry run, back off on Admin API `THROTTLED` responses, read every record back after writing, and keep a manifest so the records can be removed exactly (`scripts/demo-review-script.ts`, [demo-reviews.md](../../demo-reviews.md)).
- **Abuse and privacy controls for feedback.** Validation, a honeypot, a per-session cooldown and a same-origin check, working with and without JavaScript ([feedback.md](../../feedback.md)).
