# Testing: policy and how to run the tests

## Testing policy

The [Definition of Done](dod.md) refers to this policy. Each rule is marked:

- **In force:** applied today, with the evidence named.
- **Proposed:** written down for the team to adopt; listed as a next-step action in the [Iteration 4 retrospective](iterations/4/retrospective.md).

| # | Rule | Status |
| --- | --- | --- |
| 1 | **Unit tests** (`tests/unit`, Vitest, node) for every change to `app/lib` and to API routes. | In force (CLAUDE.md "Tests") |
| 2 | **Component tests** (`tests/components`, Vitest, jsdom) for every interactive component. They check a component on its own, with stubbed loaders and APIs. They are developer tests, **not acceptance tests**. | In force (CLAUDE.md "Tests") |
| 3 | **Coverage gate:** CI runs `npm run test:coverage` and fails below **85%** statements, branches, functions or lines (`vitest.config.ts`). Never lower a threshold or add files to `coverage.exclude` to pass. | In force, enforced by CI (`test.yml`). Coverage on `main` on 2026-12-18: 92.97% statements, 88.46% branches, 91.88% functions, 94.30% lines |
| 4 | **CI on every PR and every push to `main`:** lint, typecheck, Vitest with coverage, Playwright on mock.shop. | In force (`test.yml`) |
| 5 | **Merge only when "Tests" is green.** | In force as team practice: all 11 PRs merged in Iteration 4 were green on their last commit. A branch protection rule to enforce it is proposed |
| 6 | **E2E rules:** no product names or prices in assertions; selectors by role, label or text; pick products at runtime (see [Writing E2E tests](#writing-e2e-tests)). | In force |
| 7 | **Acceptance tests** are E2E tests that walk an acceptance criterion's Given/When/Then as the shopper or admin would (through the UI or the public endpoint), plus manual or deployed-site checks recorded with date, environment, who and result. Every acceptance criterion has one of the two. A store-dependent test (3D, try-on) counts with a recorded run against the real store. | Proposed |
| 8 | **Accessibility:** every new page or redesigned area has an axe scan (WCAG 2.2 AA tags, no serious or critical violation) and a 44x44 CSS px target check in E2E, on a phone and a desktop viewport. | In force for US-079, US-080, US-063, US-061 and the chatbot (`@axe-core/playwright`); proposed for every new page |
| 9 | **Fakes match the real API:** a fake of a Shopify or Google API is checked against the real schema (codegen types, or a schema check for Admin API documents). A new write flow is also exercised once against the real store, read-only or with a marked test entry that is deleted afterwards. | Applied for the Journal upload fake (Iteration 3), the `store_feedback` definition and the US-063 test entry, and the demo review field check ([feedback.md](feedback.md), [demo-reviews.md](demo-reviews.md)); proposed as a general rule |
| 10 | **No writes to real stores from automated tests:** CI uses mock.shop; E2E tests use the build-time fixture or route stubs for writes; `tests/staging` is opt-in, never in CI, and writes only with `RATINGS_STAGING_CONFIRM_WRITES`. | In force |
| 11 | **Flaky tests:** rerun the test alone; compare with a clean `origin/main` worktree on the same machine; record the result in [architecture.md → Known issues](architecture.md#known-issues) or the PR; never weaken an assertion or skip a test without a recorded reason. A test that passes only on a CI retry counts as flaky and is recorded. | Applied on 2026-12-11 (known issue 25); proposed as the rule |
| 12 | **Who reviews tests:** the PR reviewer checks that the tests cover each acceptance criterion and reviews test changes like code. | Applied in PRs #202, #203, #204 and #207; proposed as the rule |
| 13 | **Before each commit:** codegen if GraphQL changed, typecheck, lint, test, build, and E2E when it can run (CLAUDE.md "Verification before every commit"). | In force as a written rule for every contributor |

### Test levels

| Level | Where | Counts as acceptance evidence |
| --- | --- | --- |
| Unit | `tests/unit` | No |
| Component | `tests/components` | No |
| Integration (adapter against a fake API) | `tests/unit` (e.g. `ratings-store.test.ts`) | No |
| End-to-end | `tests/e2e` | Yes, when the test follows a criterion and runs (in CI, or in a recorded run against the real store) |
| Real-store checks | `tests/staging`, manual checks in the feature docs | Yes, with a recorded result |

## Requirements

- Node.js 22 or 24

## Setup

```bash
npm install
npx playwright install chromium
```

## Test layout

| Folder | Kind | Tool |
| --- | --- | --- |
| `tests/unit` | Unit tests for `app/lib` and API routes | Vitest (node) |
| `tests/components/<group>` | Component tests, grouped like `app/components/<group>` (`Homepage`, `Root`, `StorefrontPages`, `TrendingPage`, `Favorites` and the fitting-room tests currently sit at the top of `tests/components`) | Vitest + React Testing Library (jsdom) |
| `tests/e2e` | End-to-end tests of the shopper flows | Playwright (Chromium) |
| `tests/staging` | Opt-in checks against the real staging store and storefront; never in CI | Vitest (`*.staging.ts`), Playwright (`*.staging.spec.ts`) |

## Unit and component tests

```bash
npm test
```

`vitest.config.ts` defines two projects: `unit` (`tests/**/*.test.ts`, node environment) and `components` (`tests/**/*.test.tsx`, jsdom, with `vitest.setup.ts` loading `jest-dom` matchers and cleaning up after each test). The `~` alias points to `app/`.

Run one project or file:

```bash
npx vitest run --project unit
npx vitest run tests/unit/search.test.ts
```

Watch mode:

```bash
npm run test:watch
```

Unit tests (`tests/unit`) cover the `app/lib` modules (the list below is not exhaustive; see the folder) (order ratings, product customization (including gem options with photos and swatches, and blank photos per variant colour) and the cart customization check, the personalization preview (`customization-preview.test.ts`: engraving area parsing and text layout), the personalization charge (`personalization-addon.test.ts`: one child charge per personalized piece with its quantity, loose charges removed, the server sync, the charge product hidden by its tag; `cart-lines.test.ts`: child lines and the badge count; the cart action in `cart-customization.test.ts`), allergens, i18n, materials, metafields, order filters, profile schema/preferences/customer, recommendation engine and traits, redirect, ring category, search filters, variants, fitting room list/loader, product chatbot (`chat-question.test.ts`: normalisation and EN/PT/FR stopwords; `chat-intent.test.ts`: the source chosen for each question (US-073, US-074); `chat-store-info.test.ts`: policy and size guide excerpts; `chat-reply.test.ts`: replies the window accepts; `support-message.test.ts`: rules for messages to the team; `chat-answer.test.ts`: ranking, LLM JSON/handle validation, fallback; `chat-llm.test.ts`: prompt context, Gemini request/response and failures)) and the API/form routes (`api.profile*`, `api.recommendations`, `api.chat` (US-072: validation, product search and best-selling retrieval, Gemini and fallback paths, 503/no-store; US-073: policies, size guide, orders), `api.support-messages` (US-074: saved metaobject, rejections, no personal data in logs), `feedback-route` (US-063: the `/feedback` action and loader; see [Store feedback](#store-feedback-us-063-what-each-layer-proves)), `locale`, fitting-room move to cart, `cart` actions in `cart-actions.test.ts`, the address action in `account-addresses.test.ts`, and the `cart/:lines`, `discount/:code`, `pages/:handle`, `policies`, `account` and `robots.txt` loaders in `storefront-route-loaders.test.ts`). The try-on modules have their own tests: `try-on-catalog` (category gate, overlay/PNG resolution, CORS URLs, size parsing, piece ids), `try-on-anchors` (ear anchors, earring stacking, far-ear hiding with hysteresis, necklace projection, head mask, smoothing), `try-on-frame` (multi-piece per-frame plans, necklace draw order, earring stacks, photo-mode hysteresis), `try-on-render` (mirroring, per-layer images, overlay transforms, head clip), `try-on-camera` (constraints, error mapping, track cleanup), `try-on-upload` (file validation), `try-on-url` and `try-on-device` (cache-busting, deep links including the fitting-room look link, `Sec-CH-UA-Mobile`/UA detection). `response.test.ts` checks the worker's response finishing (`app/lib/response.server.ts`): the language and session cookies both survive on one response, plus the `Vary` merging. Localization: `messages.test.ts` (every key in EN, PT and FR, no unused keys (a key counts as used when it appears as a literal in `app/` or its prefix is built in a template such as `` `allergen.${code}` ``), no empty messages, identical placeholders, plural shapes and valid plural categories, glossary terms, French no-break spacing), `i18n-format.test.ts` (money, dates and lists per locale with hand-written expectations; server and `meta` translators), `route-meta.test.ts` (each route's page title in EN, PT and FR, the English fallback without a root locale, and the Shopify product title left untranslated), `translation-fallback.test.ts` (a PT request that gets English Shopify content renders it without error, with no hardcoded language in the query) and `locale-propagation.test.ts` (every GraphQL operation passes `$language` through `@inContext`; Hydrogen's real storefront client sends the resolved language and caches each language separately).

Component tests cover:

| Folder | Components |
| --- | --- |
| *(top level)* | `Homepage` (home loader picks hero/featured/story from the content menu with best-seller fallbacks; the hero's primary/secondary links and fallback layouts; featured spotlight/reveal hooks, collections scroll rail, scroll cue and story motion hooks; image and empty-state fallbacks), `Root` (root loader, footer failure logged as `null`, `shouldRevalidate`, `links`, `ErrorBoundary` messages by status without raw error text), `StorefrontPages` (page, policy, policies, account layout greeting and menu, collections index and all pieces with their loaders), `FittingRoomPage` (loading, login, empty, unavailable, explicit selection, QR look preselection, move to cart and its error), `Favorites`, `FittingRoomButton`, `FittingRoomView` (variant rows with colours, explicit selection, "No 3D" rows disabled, cart move per variant, sold-out Move to cart disabled, and the selected look opening one QR/camera session), `TrendingPage` (US-076: the Shopify selection as product cards, the collection sorts without the personalised one, the next-page cursor link, and separate empty, missing-collection and Shopify-error states with a retry link) |
| `account` | `Addresses` (create form, empty state, default address pre-checked, per-address action error), `Orders` (orders loader and filters, order rows with status, empty and filtered-empty states, filter submit and clear), `AccountProfile` (the profile route's form in EN, PT and FR, the "Profile updated." confirmation and the error instead of it), `OrderRatings` (US-058: star radio group with the keyboard, submit through a real `useFetcher` to a stubbed `/api/order-ratings`, pending/saved/already-rated/error states, read-only saved ratings, not-delivered and unavailable states, EN/PT/FR), `OrderRatingsRevalidation` (US-058: the real order route with a stub loader and rating action: after saving one product the confirmation stays, another product's unsaved choice stays, the order loader does not re-run for 201 or 409, a reload reads the saved rating; `shouldRevalidate` keeps the default for other actions), `RatingComment` (US-059: add and edit with the keyboard, focus on the textarea and back, character counter, empty and too-long messages without a request, pending state, server errors kept until the text changes, "In review"/"Published", EN/PT/FR), `PreferencesForm`, `PreferencesData` (US-071: download link, delete only after confirmation, a second delete blocked while one is in progress, the confirmation and the error, nothing until the profile is ready or for a logged-out shopper), `PreferencesDeleteFlow` (deleting every preference clears the profile and its storefront effects, keeps the saved preferences when the delete fails, reloads the profile when the session has expired), `PreferencesFlow` (a deleted allergy, ring size or material stops being used), `RingSizeForm`, `OrderCustomization` (US-029: the order page shows the gem colour and engraving of a customized line and nothing extra on other lines) |
| `blog` | `ArticleCard` (title linked to the article, image alt, date, author and excerpt, works without image, author or excerpt, date and byline in the active language; `ArticleTags`: tags after a visible label that names the list, labelled in the active language, nothing without tags), `BlogPages` (article page with title, byline, excerpt, featured image, safe body, tags and back link, a hidden placeholder without a featured image, the title as alt fallback; blog listing with an accessible region, the empty state, and the list kept on a page past the first; blogs index links and empty state). See [blog.md](blog.md) |
| `cart` | `CartLineItem` (including the chosen gem photo as thumbnail, and the personalization charge line nested without link or controls), `CartMain` (empty drawer, child and bundle lines grouped under their parent, summary only with a quantity), `CartSummary` |
| `chat` | `ChatWidget` (US-072: launcher/dialog open, focus and Escape/close return, POST to `/api/chat`, answer text, product link, price and image, deterministic discovery line and sold-out label, unknown reply, pending state, preserved question with retry and error on bad responses, 300-char input limit, EN/PT/FR labels; US-073: policy excerpt, login and orders links; US-074: contact form mistakes, failure and resend, confirmation with reply time, kept draft) |
| `collections` | `CatalogFilters`: app-named filter labels in EN, PT and FR; other filters keep the Shopify label; Shopify swatches beside filter values. `CollectionProducts` (US-076 shared listing: a card per product and the loaded count, the first eight images eager and the rest lazy, the given sort options with the current one selected, the toolbar kept with a message when filters match nothing, clearing a price range, no clear link when nothing is filtered, previous/next cursor links and none on a single page). `PriceRange`: no-range message, rounded bounds widened to the URL prices, invalid range disables Apply, sliders cannot cross |
| `layout` | `PageLayout` (header and footer menus with shop URLs made relative, fallback menu, favorites/fitting-room/cart counts, cart drawer and mobile menu open/close with Escape and the close buttons, predictive search results, no-results and explore states, going to the search page, clearing the input on close), `LanguageSelector` dropdown (closed trigger with the localized current language in EN/PT/FR, EN/PT/FR options with flags, names, `lang` and `aria-current`, posting path, query and hash, arrow keys/Home/End/Escape with focus return, keyboard choice, outside click and focus-out closing, inline layout) |
| `i18n` | `LocalizedComponents`: `ProductItem` and `FittingRoomView` in EN, PT and FR (labels, plurals, No 3D, the universal 3D card marker, the look button, price format) with untranslated catalog content. `LocalizedCartAndSearch`: `CartMain` (empty bag), `CartSummary` (labels, applied codes, subtotal format) and `SearchResultsPredictive` (section headings, price format, no-results quotes) in EN, PT and FR |
| `product` | `ProductPage` (product loader with selected options, deferred recommendations and reviews, 404; the description sanitized on the server into nodes, never raw HTML; meta description fallbacks; breadcrumb, description, details without empty metafields and the category standing in for an empty type, materials of the selected colour, related pieces, try-on and the fitting room as secondary actions only with an overlay), `ProductMediaGallery` (US-079: 1/2/3/4/6 images with the first full width and no empty cell, lead image eager and high priority, the rail with `aria-current`, lazy low-priority square thumbnails and scrolling to an image, failed images dropped and the layout recomputed, the loading-gate signal on load, error and cached images, the zoom view from the visible button and from the image with Escape and focus return, + / - zoom and arrows changing image only while it fits, hover zoom fetching the large image on first hover only and dismissed with Escape, no zoom on touch, the 3D tile with a sized poster, the viewer on demand with wheel zoom off and the fallback to the photos, EN/PT/FR labels), `ProductOptionSelector` (US-079: radio groups; the size row with sold-out sizes selectable, missing ones disabled, 44px targets, arrows only on overflow; material miniatures that are decorative with the label always visible, centre-cropped, lazy and low priority, the ring rule skipping a photo shared with another value, the dot fallback, sold-out materials; combined listings keep `ProductOptionPicker`; pills; EN/PT/FR), `CompactPurchaseBar` (US-079: hidden and inert until Add to bag scrolls out above, the forwarded click with no transition gating, mirrored Sold out and Adding…, the reserved height, desktop-only selectors, EN/PT/FR), `ProductInfoPanel` / `ProductDisclosure` / `ProductAbout` (US-079: section order, sections without data left out, no shipping promise beyond the existing copy, the lead paragraph, EN/PT/FR), `ProductReviews` (US-060: average, count with plural, published comments with stars, "Verified buyer" and date, comment text as plain text, no-comment and no-review states with the link to orders, unavailable/error/loading, EN/PT/FR), `AddToCartButton`, `AllergenBadge`, `CareInstructions` (US-077: a labelled, closed section whose toggle works with the keyboard, every topic of an approved multi-material profile and what it covers, watch water guidance only when the profile has it, a general fallback without materials, a contact message and no advice when nothing is approved, Shopify text rendered as plain text), `FittingRoomButton` (toggles the variant; sends a logged-out shopper to login and back to the page; the outlined action variant named by its visible text), `ProductActionButton` (selected and idle pill styles, the 52px square shape, calls its handler), `ProductMediaGate` (covers the page until the primary image is ready, reveals it after the image timeout, does not fire the timeout once the image is ready, restores the previous scroll state when unmounted early), `FavoriteButton`, `ProductBadge`, `ProductForm` (option radio groups: navigation in place with replace, arrow keys, sold-out values selectable, missing ones disabled; action layouts for 0, 1, 2 and 3 secondary actions; the favourite beside Add to bag and the ref for the compact bar; allergen guard and Personalize as before), `ProductCustomization` (gem swatch pictures with accessible names, text fallback), `ProductOptionPicker` (any value with a Shopify swatch is a round swatch), `PersonalizeDialog` (colour variants offered in the dialog and switching the variant in place, gem colours above the engraving, preview photo following the gem with blank-plate and variant fallbacks, engraving drawn on the plate only when valid and an area is set), `PersonalizationSection`, `EngravingEditor`, `PriceDelta`, `Product3dViewer` (poster while the viewer chunk loads, chunk or model load failure reported, listener removed on unmount; each test loads a fresh module because the loaded script is remembered at module level), `ProductItem`, `ProductPrice`, `ProductSlideshow` (best-seller rank and category, five-second autoplay with animated progress segments, arrows with wrap-around in both directions, autoplay from the last slide back to the first, progress restarting on a manual move with earlier segments full, focus pause (also while focus moves between its controls), hover pause, explicit pause/play control including resuming while focused, horizontal touch swipes (vertical ignored), the slide status announced only while focus is inside, reduced motion (no autoplay and no pause control), no autoplay while the page is hidden, single-product progress, no overflow on the last slide, nothing without products, gallery-image and title alt fallbacks, no image or category, back to the first slide when the list shrinks), `RecommendedProducts`, `RingSizeHelp`, swatch gallery, `TryOnButton` (button, desktop QR, phone camera, `?tryOn=1` deep link and clearing the parameter, photo hand-off) |
| `profile` | `ProfileProvider` |
| `search` | `SearchPage` (regular and predictive loaders, prompt, results, filters submitted on change, one panel open at a time and Escape, empty state and API error), `SearchForm`, `SearchFormPredictive` (refetches when a stale response lands last), `SearchResultsPredictive` |
| `shared` | `ScrollRail` (labelled native horizontal snap rail, control enable/disable by scroll position, page-sized smooth scrolling, instant scrolling under reduced motion, mouse wheel converted only while the rail can still move (left to the page at the ends), mouse drag with threshold and click suppression, touch ignored for drag), `ConfirmDialog`, `CustomizationDetails` (gem colour and engraving labels in a fixed order, engraving case kept, nothing without customization), `Dialog` (portal, scroll lock, Escape, backdrop, focus trap), `useScrollLock` (reference-counted overlapping locks restore the previous overflow) and `QrCode` (accessible SVG, deterministic modules) and `SafeHtml` (allowed article markup as real elements, no scripts, handlers or `javascript:` links, markup-like text kept as text, table cell spans, empty image slots as hidden placeholders with the slot ratio and a readable caption, uploaded slot images lazy with alt text, pairs as a two-figure grid, no classes or styles from the source, hydration without errors when blocks are nested inside a paragraph) |
| `home` | `HeroEnhancer` (US-080: pointer motion writes CSS custom properties and resets on leave; coarse-pointer and reduced-motion skips; missing-size ignore; listener failure caught; listeners removed on unmount) |
| `try-on` | `CameraStage` (visible preview element, transparent multi-layer canvas, attachment without awaiting playback, pieces joining without restarting the stream, camera released → retry, tracks stopped on unmount), `PhotoFallback` (decode, landmarker in image mode, multi-piece composition, dragging/resizing/reset, invalid/oversized files, no face), `TryOnDialog` (instant preview, background landmarker loading, multiple overlays, look copy, opaque-overlay refusal, camera failure → photo fallback + retry, start-tap path for QR links, unsupported-browser message, landmarker closed on unmount), `TryOnQrDialog` (QR, link, upload hand-off, closing) and `preload` (asset warming); `overlay.test.tsx` checks the transparency probe, the batch loader and the aspect helper |

`AddToCartButton` is tested but not currently used by the app (see [architecture.md → Known issues](architecture.md#known-issues)).

### What the localization tests do and do not prove

| Layer | Tests | Proves |
| --- | --- | --- |
| Dictionaries and UI | `messages.test.ts`, `i18n-format.test.ts`, component tests in `i18n`, `layout`, `collections`, `product`, E2E `localized-flows.spec.ts` and `language.spec.ts` | Every key exists in EN/PT/FR; interface text, prices, dates and plurals follow the active language. |
| Locale sent to Shopify | `i18n.test.ts`, `locale-propagation.test.ts` | Cookie and `Accept-Language` resolve to the right language code; every GraphQL operation uses `@inContext(language: $language)`; no code hardcodes a language; Hydrogen sends the resolved language with country `US` and keeps a separate cache entry per language. |
| Localized Shopify fixtures | `LocalizedComponents.test.tsx`, `CatalogFilters.test.tsx` | Components render the content Shopify returns (any language) without replacing it. |
| English fallback | `translation-fallback.test.ts` | A PT request that receives English content renders it without error (mocked responses). |
| Live Shopify translations | None automated | Needs PT/FR published in Shopify; follow [i18n.md → Read-only verification](i18n.md#read-only-verification). `<html lang>` changing is **not** evidence that catalog content is translated. |
| CI installation | GitHub Actions `e2e` job | Only that the hosted runner could install Chromium and its system packages; see [Continuous integration](#continuous-integration). |

## End-to-end tests

```bash
npm run test:e2e
```

Playwright builds the app and starts it with `npm run preview` on port 3000. Locally, a server already running there (for example `npm run dev`) is reused; in CI it never is (`reuseExistingServer: !process.env.CI`).

The only Playwright project is desktop Chromium. To check a phone-sized screen, set the viewport in the test (`page.setViewportSize`), as `footer.spec.ts` does.

The preview server uses the store in `.env`. CI writes this `.env` before running Playwright:

```dotenv
SESSION_SECRET=ci-test-secret
PUBLIC_STORE_DOMAIN=mock.shop
```

Playwright itself does not load `.env`. Tests that read `process.env` (the try-on gate test in `try-on.spec.ts`) only see variables set in the shell, so to run that test locally also set `PUBLIC_STORE_DOMAIN=mock.shop` in the shell that runs `npm run test:e2e`. The CI step sets no shell variable, so that test is currently skipped in CI (see [Continuous integration](#continuous-integration)).

Useful options:

```bash
npx playwright test tests/e2e/cart.spec.ts   # one file
npx playwright test --ui                     # step through tests in a browser
```

| File | Flows |
| --- | --- |
| `home.spec.ts` | Home loads; the hero collection call to action opens a collection; the hero slideshow moves through top sellers and opens a product; every featured product opens; the header logo goes back home |
| `hero.spec.ts` | US-080: hero content visible at once; pause stops autoplay and play resumes (with the mouse and focus moved out, so only the control can be pausing it); keyboard-operable controls with 44px targets and no axe violations in the hero; on a 375px phone no sideways scroll, a horizontal touch swipe changes the slide and Enter on the slide still opens it afterwards; reduced motion is static with manual controls and no autoplay/pause control; with JavaScript disabled the static hero content and collection CTA still work |
| `story-banner.spec.ts` | US-080: the story banner's scroll-driven `story-drift`/`story-rise`/`story-spark` animations run with normal motion and its CTA opens a collection with no axe violations; reduced motion leaves it static with the same content; a 375px phone has no sideways scroll and the CTA is visible |
| `landing.spec.ts` | US-080 landing refresh: the "Discover the edit" cue reaches `#featured`; featured showcase and collections rail have no serious/critical axe violations; rail previous/next controls are 44px and scroll with end states; the rail also scrolls sideways with the mouse wheel and mouse drag, and auto-scrolls near its edges then stays put once snap settles; on a 375px phone featured cards swipe in a horizontal rail and the page has no sideways scroll |
| `collection.spec.ts` | `/collections` opens a collection; a collection opens a product; home → collection → product |
| `trending.spec.ts` | US-076: Trending in the main navigation (desktop and 375px menu) opens `/trending`; keyboard focus reaches the page links; the page shows either the selection (product links to product pages, Load more without duplicates) or the missing/empty state, never another catalogue; `/collections/trending` redirects; EN/PT/FR text |
| `product-media.spec.ts` | Opening a product from the home page keeps the product page hidden behind its skeleton until the delayed primary image is ready |
| `swatch.spec.ts` | Selecting a product option (a radio in the purchase panel, US-079) updates the selected variant in the URL |
| `product-page.spec.ts` | US-079, desktop (1280px) and phone (375px, touch): the gallery has no empty cell and the rail jumps to an image; the zoom view opens from the keyboard and Escape returns focus; arrow keys change the variant in place; Add to bag works at once with motion allowed; the compact bar appears once Add to bag scrolls away and adds from it; no focused element ends under the header or the bar (each step waits for smooth scrolling to settle); no parallax animation with reduced motion and a running one without; the phone strip scrolls without page overflow and a tap opens the zoom view; every panel control is at least 44px; PT and FR gallery and section names; axe (WCAG 2.2 AA tags) finds no serious or critical violation in the page grid, the description and the compact bar. Products are picked at runtime; tests skip when the catalog has no fitting product. No product names or prices |
| `3d-viewer.spec.ts` | US-011/US-012/US-014/US-015/US-079: a product with a 3D model opens on the photos with the name and price visible before any model request; the rail's 3D entry scrolls to the 3D tile; Rotate in 3D shows `<model-viewer>` with a GLB/glTF source and `touch-action="pan-y"` (no `disable-zoom`), the model loads, dragging changes the camera orbit and the wheel over the model scrolls the page without zooming (polled, no fixed waits). Choosing another known metal changes the model material and choosing the first value again restores the original (values are read from the page, none is named; values that show the unsupported message are skipped). Unsupported colours, restoring after several changes, materials that cannot change and the message in EN/PT/FR are covered by component tests. While the model request is held, the tile shows a loading status and the purchase panel stays usable; the status clears once the model loads. On a touch viewport, a one-finger drag rotates the model and a two-finger pinch changes the field of view. A model that fails to load removes its tile and rail entry. A product without a model has no 3D tile. **Skips in CI**: mock.shop has no Model3d media |
| `customization.spec.ts` | A product with an engraving limit shows a Personalize button (no customization field on the page) that opens a dialog with the engraving row and live preview; Escape closes it. A valid engraving is added from the dialog's Add personalized piece button and shown on the cart line; over-limit and disallowed-character engravings show a message and disable that button. Skips when no product in the store has an engraving option (mock.shop has none) |
| `cart.spec.ts` | Empty cart; adding a product updates the cart count; change a line's quantity and remove it |
| `search.spec.ts` | Empty search; no results; searching from the search page and from the header |
| `chatbot.spec.ts` | US-073 on the active store: the refund policy excerpt opens the policy, an order question links to the login; US-074: the contact form at 375px (failure, resend, confirmation, axe) with `/api/support-messages` stubbed, and the real endpoint's rejections. US-072: the launcher opens the dialog with the input focused and closes with Escape/close (focus returns); on the active store's catalog (no stub), asking for a listed product gives a link that opens its page and closes the dialog, an unanswerable question gets the unknown reply, and the endpoint rejects an empty question and answers `GET` with 405; the launcher stays above the compact purchase bar at 375px; with `/api/chat` stubbed: reply and product card, unknown reply, request failure with preserved question and retry, 375px touch targets and no horizontal overflow, PT/FR labels, axe scan of the dialog and launcher |
| `favorites.spec.ts` | Logged-out shoppers are sent to log in from the favorites page, product page and product cards, with `return_to` set to the page they came from (US-078) |
| `login-redirect.spec.ts` | US-078: `/account/login` with a cross-site `Referer` or an external `return_to` redirects to itself with `return_to=/account` before anything reaches Shopify |
| `fitting-room.spec.ts` | With `/api/profile` mocked as a logged-in shopper: a piece without a model is listed, its checkbox is disabled and marked No 3D; two try-on variants selected together open one look, and the desktop QR link carries both variant ids. With a phone user agent, the same look opens the camera dialog and falls back to the photo upload when permission is denied. The look tests skip when the active catalog has fewer than two distinct try-on variants. |
| `try-on.spec.ts` | On the CI catalog, products without a transparent overlay have no Try on button. On a store with a supported piece: the desktop QR dialog, the `?tryOn=1` deep link (parameter cleared) and, with a phone user agent, the camera dialog falling back to the photo upload when permission is denied. The gate test runs only when `PUBLIC_STORE_DOMAIN=mock.shop` is set in the Playwright process environment (not via `.env`; currently skipped in CI); the flow tests scan up to 20 products and skip when none is try-on capable. |
| `preferences.spec.ts` | Allergen and ring-size deletion (US-068): a deleted allergen stops triggering the warning and a deleted ring size stops being shown |
| `preferences-data.spec.ts` | The preference data endpoints (US-071) require a logged-in shopper |
| `recommendations.spec.ts` | No suggestions are shown without preferences or favorites |
| `footer.spec.ts` | Footer "Discover" links (All pieces, Collections, Journal) are on separate lines at 1280px and 375px, and open their pages; on a short page the footer reaches the bottom of the window |
| `feedback.spec.ts` | US-063, on the [feedback fixture](#review-and-feedback-fixture): the footer link opens `/feedback`; AC1 (one post, a focused confirmation, no resend on reload); AC2 for empty and whitespace-only text (alert, focus, `aria-invalid`, text kept, no post); a failed save keeps the text; a taken handle is retried with a new one; 429 after five sends; a filled honeypot gets the normal confirmation; cross-site, no-Origin and PUT requests rejected; without JavaScript (empty message with focus, a send, a failure); PT and FR; axe, 44px targets and no sideways scroll at 375px and on desktop |
| `blog.spec.ts` | US-044: 404 for a missing blog and article, the blogs index, the first listed blog opening an article (runs on mock.shop, so CI covers the article page), the Journal listing opening an article (title, date, back link) and no horizontal scroll at 375px. The Journal checks skip when the store has no `journal` blog or no published article (e.g. mock.shop in CI). Asserts structure only, no article titles |
| `header.spec.ts` | Compact header at 375, 800 and 1279px and desktop header at 1280px, in EN, PT and FR: which controls are visible, actions available, menu contents, 44px language targets, no horizontal overflow, nav-to-actions gap |
| `language.spec.ts` | Dropdown: opens above the page (not clipped), marks the current language, closes on Escape (focus returns) and outside click, works with the keyboard alone, and fits the phone menu. Application locale only (Portuguese and French content is not published in Shopify, so translated content is not asserted). Fresh `fr-FR` and `fr-CA` browsers get French; choosing French in `en-US` and `pt-PT` browsers keeps the path and query and persists after reload and navigation; choosing English in a French browser persists; French from the phone menu with the French plural cart label. A fresh `en-US` browser gets English and a fresh `pt-PT` browser gets Portuguese, with no cookie set; choosing English in the Portuguese browser survives reload and navigation; `<html lang>` matches; choosing PT keeps the path and query, sets the cookie (HttpOnly, SameSite=Lax) and persists after reload; choosing from the mobile menu at 375px (44px targets, no horizontal overflow); the cart, other cookies and currency are unchanged after switching; `/locale` rejects unsupported languages, external redirects and GET; pages send `Vary: Cookie, Accept-Language` |
| `language-layout.spec.ts` | In PT and FR at 375px: home, collections, all pieces, bag, search and a product page do not scroll sideways; header, menu drawer and product page controls stay on screen and their text does not overflow (text cut on purpose with an ellipsis is allowed) |
| `order-ratings.spec.ts` | US-058 rating endpoint on the preview server: GET is 405; POST without a same-site `Origin` is 403; an anonymous POST with forged identity fields is 401; responses are `no-store`. Nothing reaches Shopify |
| `rating-comments.spec.ts` | US-059 comment endpoint, same checks as the rating endpoint (405, 403, 401 with forged identity and status fields, `no-store`). Nothing reaches Shopify |
| `product-reviews.spec.ts` | US-060: a product page has a "Reviews" region that finishes loading and shows a known state (normally a summary, as the build has fixed reviews); the invitation of a product without reviews links to `/account/orders`. No product names or prices |
| `review-sort-filter.spec.ts` | US-061, on the [review fixture](#review-and-feedback-fixture): sorting by highest, lowest and newest reorders the list, with ties in a fixed order; a star filter shows only that rating, from all the reviews, and leaves the average alone; empty filter and Clear filter; "Show more" adds ten, focuses the first new review and does not scroll; shared links, unknown values and the server-rendered HTML (no IDs, no drafts); Back; a variant change keeps the list; example and verified labels; PT and FR; 44px targets, axe and no sideways scroll on phone and desktop |
| `care.spec.ts` | US-077: the product page's Care instructions section (a disclosure under the purchase actions since US-079) is a 44px target, opens and closes with Enter, shows care topics or the contact-for-advice message, and fits a 375px screen; a product with an approved care profile shows its topics. That last test **skips** when no product has an approved profile (mock.shop in CI, or before the profiles are approved). No product names or prices |
| `localized-flows.spec.ts` | In fresh `pt-PT` and `fr-FR` browsers: home (title, announcement, hero link), collection (sort and "pieces loaded" label), product page (add to bag or sold out, the Shipping section and the gallery's name), empty bag, search, logged-out favorites, 404 page. Interface text only; catalog content is not asserted |

Customer account routes (`/account/*`) are not covered, because they need Shopify Customer Account OAuth. Only the storefront's own `return_to` check on `/account/login` runs here (`login-redirect.spec.ts`).

### Sign in with Google (US-078): what each layer proves

| Layer | Where | What it proves |
| --- | --- | --- |
| Unit | `redirect.test.ts` | `resolveLoginReturnTo`: same-origin `return_to`/`redirect` kept; external, protocol-relative and auth-route targets fall back to `/account`; a same-host `Referer` is used (scheme ignored), a cross-site or malformed one is not; the result is stable. `loginUrl` encodes the return path |
| Route integration | `account-login.test.ts` | The real `account_.login` loader with a fake `customerAccount`: a safe `return_to` starts Shopify login with the country, locale and hints; otherwise it redirects once to itself with a safe `return_to` and never calls Shopify |
| Component | `FavoriteButton.test.tsx`, `FittingRoomButton.test.tsx`, `Favorites.test.tsx` | Logged-out buttons and links send the current page as `return_to` |
| E2E (preview) | `favorites.spec.ts`, `login-redirect.spec.ts` | See the table above |
| Live staging (opt-in) | `tests/staging/google-sign-in.staging.spec.ts`, `npm run test:staging:google-sign-in` (`playwright.staging.config.ts`) | On the deployed staging storefront, desktop Chrome and a Pixel 7 profile: home → Account (or the phone menu's My account) → Shopify's hosted login shows a Google option and the email field → Google's `accounts.google.com` page opens → Back returns to the hosted login (Google and email still offered) → Back returns to the store home page. Enters no credentials and signs nobody in. Never part of `npm run test:e2e` or CI. Needs `STAGING_URL` (public `https://` URL) in the shell; it sends no extra headers, so a password-protected Oxygen deployment must be made reachable another way |
| **Not automated** | — | Completing a real Google sign-in, returning with a session, the orders of an existing customer, cancelling on Google's consent screen, and logout. Shopify and Google own these pages and the suite must not use real Google accounts; check them by hand on staging (desktop and phone) |

Run the staging check (Bash; in PowerShell set `$env:STAGING_URL` first):

```bash
STAGING_URL=https://<staging-storefront> npm run test:staging:google-sign-in
```

### Order ratings (US-058): what each layer proves

| Layer | Files | Proves |
| --- | --- | --- |
| Unit | `ratings-rules.test.ts` | Rating values (only JSON integers 1–5), payload validation, browser identity fields ignored, grouping by product, deterministic handles, the full-order delivery predicate (split shipments, FULFILLED without delivery, cancelled fulfillments, pickup) |
| Adapter HTTP contract | `ratings-store.test.ts`, `ratings-admin-token.test.ts` | The production `ShopifyRatingStore` and token provider against a fake Admin API: request URL, headers and variables; create-only (no upsert/update; a retry reaches `metaobjectCreate`); the adapter's handling of the two **modelled** answers to a taken handle (rejection, or a renamed record that it deletes), including a test showing that a failed clean-up leaves two records; reads by exact handle; HTTP/GraphQL/network failures are errors; client credentials exchange, caching, renewal and 401 recovery. The fake's handle rules are assumptions: these tests do **not** show what Shopify actually does |
| Route integration | `api-order-ratings.test.ts` | The real `api.order-ratings` action and order-page loader with the real service, eligibility loader and adapter, with fake Customer Account and Admin APIs (`tests/unit/support/ratings-fakes.ts`): auth, same-origin, ownership, product membership, delivery, pagination of lines/fulfillments/items and its fail-closed limit, upstream failures without writes, duplicates and concurrency, later orders, reload, cross-customer isolation, `no-store` |
| Components | `tests/components/account/OrderRatings.test.tsx` | Keyboard use and all UI states in EN/PT/FR |
| E2E (preview) | `order-ratings.spec.ts` | Endpoint rejections without any login or Shopify write |
| Rating UI in Playwright | **Not covered (blocked)** | The order page is server-rendered behind the Customer Account session: without a real OAuth session the worker answers `/account/orders/:id` with a 302 to login, and the client data request (`.data`) is a server-made redirect too. Playwright's `page.route` only sees browser traffic, so the project's interception approach (used for `/api/profile`) cannot supply the order or fake Shopify for these loaders, and a reload always goes through the server. Rendering it would need a server-side fake injected into a separate E2E-only build, which is not set up (no production login bypass). The UI flow is covered by the component tests above and must be checked on staging |
| Live Shopify (opt-in, staging only) | `tests/staging/rating-storage.staging.ts`, `npm run test:staging:ratings` (`vitest.staging.config.ts`) | Shopify's real answer to an explicit-handle collision and to concurrent creates with different values, and the final stored state. Never part of `npm test` or CI; writes only when `RATINGS_STAGING_CONFIRM_WRITES` equals the store domain. Reads its variables from the shell only (not from `.env`); the optional read-only `RATINGS_STAGING_INSPECT` counts the records of one storefront-made rating. See [architecture.md → Staging verification](architecture.md#staging-verification) |
| **Not automated** | — | A real signed-in buyer, real delivery data and real metaobject writes (the staging suite covers storage only, and only when run by hand). mock.shop has no customer accounts or Admin API, and the suite must not write to a shop. Follow [architecture.md → Staging verification](architecture.md#staging-verification). Mocked tests do not prove the live Shopify integration. |

### Rating comments and product reviews (US-059, US-060): what each layer proves

| Layer | Files | Proves |
| --- | --- | --- |
| Unit | `ratings-comments.test.ts`, `product-reviews.test.ts` | Comment validation (empty, blank, control characters, exactly 1000 vs 1001 code points including emoji, non-text, forged fields ignored); fixed rating and comment handles (a changed hash would orphan saved records); average to one decimal, invalid values ignored, filled stars, number formatting per language |
| Adapter HTTP contract | `comments-store.test.ts`, `product-reviews.test.ts` | Against the fake Admin API: every save is a `metaobjectUpsert` with `DRAFT` and only the needed fields; an edit of a published comment goes back to draft; reads by exact handle with ID checks; failures are errors; userErrors logged as codes only; the product listings filter on `fields.product_id`, paginate, select no customer/order IDs, fail closed past the page limit (and accept exactly the limit), list only published comments, newest first, up to the limit; `loadProductReviews` states and the worker cache (hits are served from the cache, errors are not cached). The fake's filter and status behaviour are assumptions about Shopify |
| Route integration | `api-rating-comments.test.ts` | The real `api.rating-comments` action and order loader with the real service and stores: save to review, empty/too long not saved, edit back to review, not rated (409), product not in order, another customer's order, anonymous, cross-origin, method/JSON, unavailable, verification failure, storage failure; the order page shows the customer's comment and status after a reload |
| Components | `RatingComment.test.tsx`, `ProductReviews.test.tsx` | All UI states, keyboard and focus, EN/PT/FR |
| E2E (preview) | `rating-comments.spec.ts`, `product-reviews.spec.ts` | Endpoint rejections; the reviews region renders on a real product page |
| **Not automated** | — | A real signed-in comment, publishing it in the Shopify admin and seeing it on the product page, and the real `fields.product_id` filter. Follow [architecture.md → Staging verification for comments and reviews](architecture.md#staging-verification-for-comments-and-reviews-manual). |

### Sort and filter reviews (US-061): what each layer proves

| Layer | Files | Proves |
| --- | --- | --- |
| Unit | `review-listing.test.ts` | Parameter validation (incl. the page limit and repeated parameters), links (defaults left out, page reset), variant links, sorting, tie-breaking, filtering, counts and pages (a filtered list stops at its own last page) |
| Unit, with the fake Admin API | `product-reviews.test.ts` | Comments beyond the first page are read; `submitted_at` with, without and with an invalid value; equal dates by record ID; incomplete published records skipped; demo label without IDs; one cache entry per product for every sort, filter and page; an unexpected error or a failing cache gives the error state instead of throwing |
| Components | `ReviewList.test.tsx` | Controls, announcements, focus (also when "Show more" adds nothing), busy state (not while leaving the page), page reset on a new filter and labels through a real router and the real listing, in EN, PT and FR |
| E2E | `review-sort-filter.spec.ts` | Both acceptance criteria and the URL state on the built storefront |
| **Not automated** | — | The real store: the `submitted_at` field and the 121 demo comments were read back by hand on 16 December 2026 ([demo-reviews.md](demo-reviews.md)); how Shopify treats a taken handle is untested; screen reader output |

### Review and feedback fixture

mock.shop has no Admin API, so the build that Playwright serves has fixed reviews and a fake
feedback write (`tests/e2e/fixtures/`). `playwright.config.ts` sets `E2E_REVIEWS_FIXTURE=1`
for its web server; a Vite plugin then replaces **two** imports, and nothing else:

- the Admin client of `product-reviews.server.ts` (US-061): the real loader, cache, date
  rules, sorting and filtering run on the fixed records;
- the Admin client of `feedback/feedback-store.server.ts` (US-063): the real `/feedback`
  action runs up to the write, which `feedback-admin-client.ts` accepts without a
  connection. It refuses a create without a neutral `feedback-<uuid>` handle; markers in
  `feedback-data.ts` make it refuse a save (failure) or answer the first handle as taken
  (retry). **No E2E test writes to a store**, even when `.env` has Admin credentials.

No workflow, npm script or app file knows about it (the flag keeps its US-061 name).

- A normal build has the opposite check: it **fails** if a fixture module is in the bundle.
  With the flag, a build refuses to run when a deployment token is set.
- After `npm run test:e2e`, `dist/` holds the fixture build. Deployments always build again.
- Locally Playwright reuses a server already on port 3000. Stop it first: a server started
  with `npm run preview` or `npm run dev` has no fixture, so these specs fail.

### Store feedback (US-063): what each layer proves

| Layer | File | What it proves |
| --- | --- | --- |
| Unit | `feedback.test.ts` | Validation shared by the form and the server (empty and whitespace-only, 1000 vs 1001 code points, optional email), honeypot and cooldown rules |
| Route integration | `feedback-route.test.ts` | The real `/feedback` action and loader with a real signed session and a fake Admin API: saved fields, one-time confirmation, every rejection without a write, 429, honeypot, 503 paths, nothing personal in the logs |
| Components | `feedback/FeedbackPage.test.tsx` | Form states, focus, announcements, double submit, EN/PT/FR |
| E2E | `feedback.spec.ts` | Both acceptance criteria, failure, 429, honeypot, origin checks, no-JavaScript path, PT/FR, axe, 44px targets and no sideways scroll, on the [feedback fixture](#review-and-feedback-fixture) |
| **Not automated** | — | The real `store_feedback` definition and write; see [feedback.md → Staging check](feedback.md#staging-check-manual-after-the-definition-exists) |

### Product care (US-077): what each layer proves

Unit tests (`care.test.ts`, `care-loader.test.ts`, `care-profile-content.test.ts`,
`sync-care-profiles.test.ts` with the fake Shopify in `tests/unit/support/care-fakes.ts`)
cover the approval and fallback rules, watch water guidance, the language-neutral queries,
the content files and the create-only script. Component tests cover the accordion states and
labels in EN, PT and FR. The E2E spec runs on any store; real Shopify translations of profile
text and the cache delay after an admin edit are checked by hand. See
[care.md → Tests](care.md#tests).

### Writing E2E tests

- Shared helpers live in `tests/e2e/support/` (`cart.ts`: `addProductToBag`, `cartCount`, `cartBadge`, `openCartLabel`, `openAvailableProduct`; `catalog.ts`: `productLinks`, `findProducts`, `openProduct`, which retry around hydration navigations and wait for the image gate before looking for buttons (the gated page is `aria-hidden`); `language.ts`: `languageTrigger`, `languageOption`, `chooseLanguage`, `expectCurrentLanguage` for the dropdown; `layout.ts`: `expectTouchTarget`, which retries until layout settles; `api.ts`: `postJson` and `sendForm` (URL-encoded, for page actions), which send each request from its own request context; `product.ts`: `waitForProductPage`, which waits for the product heading while the page is hidden behind the image gate, and `purchasePanel`/`purchaseButton`, which find Add to bag inside the purchase panel, because the compact purchase bar mirrors the same button and can show for a moment while the page scrolls back to the top after a client-side navigation; `a11y.ts`: `seriousViolations`, an `@axe-core/playwright` scan with the WCAG 2.2 AA tags scoped to the given selectors; `scroll.ts`: `waitForScrollToSettle`, because the site scrolls smoothly and focus or anchor scrolls take a moment). Playwright collects only `*.spec.*`/`*.test.*` files (its default `testMatch`), so support files are not run as tests.
- Prices are formatted per locale: when asserting them, set the locale explicitly (`LocaleContext.Provider`) and write the expected string out; pt-PT and fr-FR put a no-break space before `€`. Testing Library's default normalizer turns that into a normal space in the element text only, so use `{normalizer: (text) => text}` or compare `textContent`.
- The browser language is pinned to `en-US` in `playwright.config.ts` (`use.locale`), because the storefront negotiates its language from `Accept-Language`. To test Portuguese, use `test.use({locale: 'pt-PT'})` or switch with the selector, as `language.spec.ts` does.
- Find elements by role, label or text (`getByRole`, `getByText`), not by CSS classes.
- Do not depend on store data: never assert product names or prices. Pick products at runtime (for example the first link in `/collections/all`) and assert structure and behaviour, such as the cart count going up.
- A POST that the server rejects before reading its body (e.g. 401/403 from an `api.*` route) can make the local MiniOxygen preview reset the next request on the same keep-alive connection (`ECONNRESET`). A `Connection: close` request header is not enough (Playwright may still reuse the connection); send each such POST from its own `playwright.request.newContext()` with `postJson` from `tests/e2e/support/api.ts`, as `order-ratings.spec.ts` and `rating-comments.spec.ts` do. Do not relax the assertions.
- Wait for server actions when the UI updates optimistically, for example the cart `POST` before leaving the page.
- Try-on needs `custom.try_on_overlay` on an earring or necklace. `tests/e2e/try-on.spec.ts` and `tests/e2e/fitting-room.spec.ts` scan up to 20 product pages for a Try on button and skip their flow tests when the active catalog has none; the try-on gate test only runs when `PUBLIC_STORE_DOMAIN=mock.shop` is set in the shell environment of the Playwright process (it is skipped in CI today). The fitting-room spec mocks `/api/profile` to simulate a logged-in customer without Customer Account OAuth, and asserts the "No 3D" row with a product that has no overlay. The phone tests stub `navigator.mediaDevices.getUserMedia` with `page.addInitScript` so the camera-denied fallback can be asserted without a permission prompt. Real face detection is verified manually on a phone; the landmarker itself is mocked in component tests.

## Coverage

```bash
npm run test:coverage
```

Runs the Vitest projects with V8 coverage over `app/**/*.{ts,tsx}` (excluding the entry files, `app/routes.ts`, `*.d.ts` and `app/graphql/**`). `vitest.config.ts` sets the minimum thresholds: 85 % for statements, branches, functions and lines (TASK-006; TASK-005 started at 45/40/45/45); the command fails below them. Reporters are `text`, `json-summary` and `json` (`reportOnFailure: true`). In CI this replaces `npm test` (TASK-005).

A pull request must not lower coverage below these thresholds. New code comes with tests; do not reach the numbers by adding files to `coverage.exclude`, and do not lower a threshold to make CI pass. Branches have the smallest margin, so untested conditionals are the usual cause of a failure: run `npm run test:coverage` and read the `Uncovered Line #s` column for the files you changed.

Writing route and layout component tests (TASK-006):

- Render routes with `createRoutesStub` from `react-router` and fake loaders/actions; pass a `LocaleContext.Provider` when the language matters. Read expected text from the dictionary (`createTranslator('en')`) instead of copying English strings.
- Hydrogen's `<Pagination>`, `Analytics` and cart/analytics hooks do not see the stub router or have no provider in tests; replace only those exports with `vi.mock('@shopify/hydrogen', async (importOriginal) => ({...await importOriginal(), ...}))`, as `Orders.test.tsx`, `SearchPage.test.tsx` and `PageLayout.test.tsx` do.
- Pass the same promise objects on every render to components that `<Await>` them (`PageLayout`'s `footer`, `isLoggedIn`, `cart`). A new promise per render re-suspends the boundary and drops `useFetcher` data, which breaks the predictive search panel in tests.
- jsdom has no `IntersectionObserver`; stub it (`vi.stubGlobal`) when a `<Link prefetch="viewport">` renders.

## Static checks

```bash
npm run lint
npm run typecheck
```

`npm run lint` also rejects untranslated UI text in `app/**/*.tsx`: literal text in JSX (`react/jsx-no-literals`, symbols such as `→` or `·` allowed) and literal `aria-label`, `title`, `alt` or `placeholder` values with letters (`no-restricted-syntax`). See [i18n.md → Adding a string](i18n.md#adding-a-string).

## Continuous integration

`.github/workflows/test.yml` runs on pushes to `main` and on pull requests:

- **test**: install, lint, typecheck and `npm run test:coverage` (unit and component tests with the coverage thresholds above). A coverage report is then posted to the pull request by `davelosert/vitest-coverage-report-action` (also when tests fail, not when lint or typecheck failed). This job does not build; the e2e job builds the app through `npm run preview` (`shopify hydrogen preview --build`, without `--codegen`), so run `npm run build` locally before committing to catch codegen drift.
- **e2e**: writes the `.env` shown above and runs the Playwright tests against [mock.shop](https://mock.shop), so no repository secrets are needed. On failure the job uploads the `playwright-report` folder, but the CI reporter is `github` (`playwright.config.ts`), which does not write that folder, so the artifact is probably empty; traces from retries go to `test-results/`, which is not uploaded. Known gaps (workflow changes, not made in documentation work): the try-on gate test is skipped because `PUBLIC_STORE_DOMAIN` is not set in the step's environment, and the report artifact.
  - The job runs on `ubuntu-24.04` (not `ubuntu-latest`) with a 30-minute timeout. `npx playwright install --with-deps chromium` installs system packages with `apt`, and a pinned image keeps that package set predictable. Pinning does **not** fix DNS or package-mirror outages on the hosted runner.
  - The install step is tried up to three times (15 s, then 30 s between attempts) and fails the job if all three fail. A failure at this step happens before any test runs; it is an environment problem, not a test failure, so do not change assertions because of it. If it keeps failing, check the log for `Temporary failure resolving` and rerun later.

Other workflows: `oxygen-deployment-*.yml` deploys every push on any branch to Oxygen with `shopify hydrogen deploy` (it runs no tests and does not wait for `test.yml`); `sync.yml` and `sync-issues.yml` mirror branches and issues to another repository and are not part of testing.
