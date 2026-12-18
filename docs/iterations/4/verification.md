# Verification and acceptance: Iteration 4

Each Iteration 4 story is covered by automated tests, documentation and review. This page shows the evidence for each acceptance criterion and for each Definition of Done item. Evidence comes from the PRs, the CI runs, the tests on `main` (`7985a67`) and the docs (read on 2026-12-18).

## Verified per story

All 11 PRs had green `test` and `e2e` jobs on their last commit. The last run on `main` (50260302876) passed 2,388 Vitest tests and 179 Playwright tests (2 of them on retry). The 27 store-dependent E2E tests skip on mock.shop and run against the real store as an opt-in local run.

| Story | PR | Unit and component tests | E2E acceptance tests | Documentation | Approved by | Other evidence |
| --- | --- | --- | --- | --- | --- | --- |
| US-079 Redesigned product page (#176) | #198 | `product-page-media`, `-options`, `-zoom` unit tests; 14 product component test files | `product-page.spec.ts`: 12 tests incl. axe, 44px targets, reduced motion, PT/FR (CI) | product-page.md, architecture.md, testing.md | beoziel | Prototype approved 2026-12-10; lab budgets against the previous page ([product-page.md](../../product-page.md#budgets-and-measurements)) |
| US-015 Fast page with a 3D model (#36) | #199 | `Product3dViewer`, `ProductMediaGallery` | 2 tests in `3d-viewer.spec.ts` (real store, opt-in) | product-page.md, testing.md | matilde-sousa | |
| US-014 Touch rotation and zoom (#35) | #200 | `Product3dViewer`, `ProductMediaGallery` | "touch drag rotates the model and pinch zooms it" (real store, opt-in) | product-page.md, architecture.md, testing.md | matilde-sousa | |
| US-072 Chatbot: products (#93) | #203, #205 | `chat-answer`, `chat-llm`, `chat-question`, `api-chat`, `ChatWidget` | `chatbot.spec.ts`: catalog answers with a product link, "does not know" (CI) | chatbot.md | beoziel (#203) | |
| US-073 Chatbot: policies and orders (#94) | #206 | `chat-store-info`, `chat-intent`, `chat-reply` | Refund policy quoted and linked; guest asked to sign in for orders (CI) | chatbot.md | tiagoanoliveira, matilde-sousa | |
| US-074 Message to the team (#95) | #206 | `api-support-messages`, `support-message` | Message sent, reply time confirmed; invalid messages and other sites rejected (CI, endpoint stubbed) | chatbot.md (Shopify setup) | tiagoanoliveira, matilde-sousa | |
| US-061 Sort and filter reviews (#82) | #202 | `review-listing`, `product-reviews`, `ReviewList` and others | `review-sort-filter.spec.ts`: 14 tests (CI, fixture reviews) | demo-reviews.md, testing.md | matilde-sousa, beoziel | Demo reviews seeded after a dry run and read back from the Admin API |
| US-012 3D model follows the metal (#33) | #204 | `model3d-color`, `Product3dViewer`, `ProductMediaGallery` (message in EN/PT/FR) | "the 3D model follows the selected metal and returns to its own material" (real store, opt-in) | product-page.md, testing.md | matilde-sousa, beoziel | |
| US-080 Interactive homepage hero (#177) | #207 | `Homepage`, `HeroEnhancer`, `ProductSlideshow`, `ScrollRail` | `hero.spec.ts`, `story-banner.spec.ts`, `landing.spec.ts`: pause, keyboard, axe, swipe, reduced motion, no JavaScript (CI) | home-hero.md | beoziel, tiagoanoliveira | |
| US-016 "3D" marker (#37) | #208 | `model3d`, `ProductItem` | "no 3D marker" (CI); "shows a 3D marker" (real store, opt-in) | product-page.md | tiagoanoliveira, beoziel | |
| US-063 Store feedback (#84) | #209 | `feedback`, `feedback-route`, `FeedbackPage` | `feedback.spec.ts`: 15 tests incl. no-JavaScript, PT/FR, axe (CI, fixture store) | feedback.md | — | Real-store check from a local preview on 2026-12-18 (marked test entry and empty submission); read-only check of the `store_feedback` definition |

## How the evidence is classified

- **Test levels** are defined in [testing.md → Test levels](../../testing.md#test-levels). Acceptance evidence is an E2E test that follows the criterion, or a manual or deployed-site check with a recorded result. Unit and component tests support the criteria.
- **CI** means the test runs in "Tests" on mock.shop. **Real store, opt-in** means the test needs data mock.shop does not have (3D models) and runs locally against the store.
- **Stub / fixture** means the test replaces the store or API, so it checks the storefront behaviour without writing to Shopify.

## Per story

Criteria are quoted from the issues. Test names are the Playwright titles or the test file.

### US-012: 3D model shows the selected colour or metal (#33, PR #204)

| Criterion (issue) | Tests | Runs in CI | Other evidence |
| --- | --- | --- | --- |
| Given a product has a 3D model and several color options, when I select a different color, then the model shows that color | E2E `3d-viewer.spec.ts` "the 3D model follows the selected metal and returns to its own material". Support: `Product3dViewer.test.tsx` "applies the selected metal tone ...", `model3d-color.test.ts` | E2E skips in CI; unit and component run | — |
| Given the color cannot be shown on the model, then the model keeps its default look and a clear message says so | Component `ProductMediaGallery.test.tsx` (message in EN/PT/FR), `Product3dViewer.test.tsx` (default restored). No E2E | Component only | — |

### US-014: Rotate the 3D model with touch (#35, PR #200)

| Criterion (issue) | Tests | Runs in CI | Other evidence |
| --- | --- | --- | --- |
| Given I am on a touch device, when I drag one finger on the viewer, then the model rotates | E2E "touch drag rotates the model and pinch zooms it" (emulated touch). Support: `Product3dViewer.test.tsx` | E2E skips in CI | — |
| Given I pinch on the viewer, then the model zooms | same E2E; component "blocks wheel zoom without preventing the page scroll, while touch zoom stays enabled" | E2E skips in CI | — |

### US-015: Product pages open quickly with a 3D model (#36, PR #199)

| Criterion (issue) | Tests | Runs in CI | Other evidence |
| --- | --- | --- | --- |
| Given I open a product page, when it loads, then I see the photo, name and price right away | E2E "a product with a 3D model opens on the photos and its tile loads the viewer on demand"; lab budgets in [product-page.md](../../product-page.md#budgets-and-measurements) (local preview, 2026-12-11) | E2E skips in CI | Lab budgets measured on a local preview (product-page.md) |
| Given the 3D view is still loading, then I see a loading indicator, and the rest of the page stays usable | E2E "shows a loading indicator while the 3D view loads and keeps the page usable"; component `Product3dViewer.test.tsx` (loading indicator) | E2E skips in CI | — |

### US-016: "3D" marker on products with a model (#37, PR #208)

| Criterion (issue) | Tests | Runs in CI | Other evidence |
| --- | --- | --- | --- |
| Given a product has a 3D model, when I see its card, then a "3D" marker is shown | E2E "a product card shows a 3D marker when the product has a model"; `model3d.test.ts`, `ProductItem.test.tsx` | E2E skips in CI; unit and component run | — |
| Given a product has no model, then no marker is shown | E2E "a product card has no 3D marker when the product has no model" | Runs in CI | — |

### US-061: Sort and filter reviews (#82, PR #202)

| Criterion (issue) | Tests | Runs in CI | Other evidence |
| --- | --- | --- | --- |
| Given I am on a product's reviews, when I sort by newest or highest rating, then the list reorders | E2E `review-sort-filter.spec.ts` "sorting by highest, lowest and newest reorders the reviews"; `review-listing.test.ts` | Runs in CI (fixture reviews) | Demo reviews seeded in the real store on 2026-12-16 after a dry run, then read back from the Admin API ([demo-reviews.md](../../demo-reviews.md)) |
| Given I filter by star rating, then only reviews with that rating are shown | E2E "filtering by stars shows only those reviews and leaves the average alone" | Runs in CI | as above |

### US-063: Send feedback about the store (#84, PR #209)

| Criterion (issue) | Tests | Runs in CI | Other evidence |
| --- | --- | --- | --- |
| Given I open the feedback form, when I write a message and send it, then the team receives it | E2E `feedback.spec.ts` "AC1: sent feedback is confirmed once and a reload does not resend it" (fixture store); `feedback.test.ts`, `feedback-route.test.ts` | Runs in CI (fixture) | Real store, from a local preview: on 2026-12-18 at about 00:44 UTC, Claude Code sent one marked test entry and one empty submission, with the explicit authorization of a team member (tiagoanoliveira) ([feedback.md](../../feedback.md)) |
| Given the message is empty, then I see a message and it is not sent | E2E "AC2: an empty message shows a message and is not sent" and the whitespace-only case; "without JavaScript: an empty message is refused with focus ..." | Runs in CI | Empty submission in the same local preview run |

A read-only check of the `store_feedback` definition on the same day found Storefront access switched on. It was switched off and the check repeated ([feedback.md](../../feedback.md)).

### US-072: Ask the chatbot about products (#93, PRs #203 and #205)

| Criterion (issue) | Tests | Runs in CI | Other evidence |
| --- | --- | --- | --- |
| Given I open the chatbot, when I ask about a product, then it answers with the product and a link | E2E "real catalog › answers about a product and opens its page" (mock.shop catalog, product fallback without a model key); "renders the answer with a card that links to the product" (stubbed); `chat-answer.test.ts`, `chat-llm.test.ts` | Runs in CI; **flaky** in run 50260302876 (passed on retry) | Gemini check described in [chatbot.md](../../chatbot.md) |
| Given I ask something it does not know, then it says so | E2E "real catalog › says it does not know when the question names no product"; "shows the unknown reply when it cannot answer" | Runs in CI | — |

### US-073: Ask the chatbot about sizing, shipping, returns and orders (#94, PR #206)

| Criterion (issue) | Tests | Runs in CI | Other evidence |
| --- | --- | --- | --- |
| Given I ask about sizing, shipping or returns, then the chatbot answers from the store policies and size guide | E2E "real store › quotes the refund policy and opens it" (refunds only; flaky in run 50260302876). Shipping and sizing: `chat-store-info.test.ts`, `chat-intent.test.ts` | Refund E2E runs in CI; the others are unit only | — |
| Given I ask about an order, then I am asked to log in to see it | E2E "real store › asks a guest to log in to see an order" | Runs in CI | — |

### US-074: Talk to a person when the chatbot cannot help (#95, PR #206)

| Criterion (issue) | Tests | Runs in CI | Other evidence |
| --- | --- | --- | --- |
| Given the chatbot cannot answer, when I ask for a person, then I can send my message to the team | E2E "message to the team › sends a message and confirms the expected reply time" (endpoint stubbed); "the endpoint rejects invalid messages and other sites"; `api-support-messages.test.ts`, `support-message.test.ts` | Runs in CI (stub) | A `support_message` entry exists in the store ([feedback.md](../../feedback.md)) |
| Given I send a message to the team, then I see a confirmation with the expected reply time | same E2E | Runs in CI | — |

### US-079: Redesigned product page (#176, PR #198)

| Criterion (issue, shortened) | Tests | Runs in CI | Other evidence |
| --- | --- | --- | --- |
| 1. A redesigned layout presents the product's existing images | E2E `product-page.spec.ts` "lays the images out without an empty cell and the rail jumps to an image"; `ProductMediaGallery.test.tsx` | Runs in CI if the catalog has a product with 3+ images | — |
| 2. Layout adapts to 1, 2, 3+ images or a 3D model, without empty areas, duplicates or invented content | `product-page-media.test.ts`; same E2E | Unit runs | — |
| 3. Purchase area stays accessible while scrolling, without waiting for an animation | E2E "shows the compact bar once Add to bag scrolls away, and adds from it"; "adds to the bag right away, before any motion has finished" | Runs in CI | — |
| 4. Variant change keeps price, availability, controls and images consistent | E2E "changes the variant from the keyboard with the arrow keys, in place"; `ProductForm.test.tsx`, `CompactPurchaseBar.test.tsx` | Runs in CI if a product has several options | — |
| 5. Description and details in a clearer structure from existing data | `ProductInfoPanel.test.tsx`, `ProductPage.test.tsx` | Component only | — |
| 6. Images failing or data missing: page works, sections omitted | `ProductMediaGallery.test.tsx` (failed image and model removed) | Component only | Manual check "Image failure" in product-page.md |
| 7. Reduced motion disables scroll-linked motion | E2E "drifts the images on scroll, and not at all with reduced motion" | Runs in CI | — |
| 8. Touch, keyboard and native navigation without traps; focus never hidden | E2E "never hides a focused element under the header or the compact bar"; "opens the zoom view from the keyboard and returns focus on Escape"; "swipes through a strip without page overflow and taps an image to zoom" | Runs in CI | Keyboard, touch and screen-reader checklist in product-page.md |
| 9. Customization, favourites, fitting room, try-on, care, reviews and related products still available | `ProductForm.test.tsx`, `ProductPage.test.tsx`, `TryOnSection.test.tsx`, `FittingRoomButton.test.tsx` | Component only | — |
| 10. EN/PT/FR | E2E "pt-PT/fr-FR: the gallery and sections speak the shopper's language" | Runs in CI | — |
| 11. Performance and accessibility budgets met, staging results recorded | Budgets measured on a local preview on 2026-12-11 ([product-page.md](../../product-page.md#budgets-and-measurements)): all met except the JavaScript target (+9.1 KB against +5 KB, within the +10 KB ceiling). E2E "the redesigned areas have no serious or critical axe violations"; "keeps every purchase control at least 44px" | Axe and target E2E run in CI | Budgets met in the local lab run; staging run is a next step |

The issue's extra DoD item "Realistic desktop and mobile design approved before implementation" has evidence: the prototype in closed PR #197 states "design approved on 2026-12-10". That approved design included merchant-authored story sections, which were later dropped (see [ai-log.md](./ai-log.md)).

### US-080: Interactive homepage hero (#177, PR #207)

| Criterion (issue) | Tests | Runs in CI | Other evidence |
| --- | --- | --- | --- |
| Agreed interactive presentation with links | E2E `hero.spec.ts` "shows the content at once and can be paused and resumed"; `Homepage.test.tsx`, `ProductSlideshow.test.tsx` | Runs in CI | Manual checklist in [home-hero.md](../../home-hero.md) |
| Content and calls to action without waiting for an animation | same E2E | Runs in CI | — |
| Reduced motion: static or reduced equivalent | E2E "with reduced motion › is static with manual controls and no autoplay or pause control" | Runs in CI | — |
| Animation code or media fails: static hero remains | E2E "without JavaScript › keeps the static hero content and links working" | Runs in CI | — |
| Desktop and mobile without trapping scroll or blocking menus and bag | E2E "on a phone › fits without sideways scrolling and changes slides on a touch swipe" | Runs in CI | — |
| Keyboard controls; pause for moving content | E2E "has keyboard-operable controls with 44px targets and no axe violations"; pause test above | Runs in CI | — |
| EN/PT/FR; Shopify content model | `Homepage.test.tsx` | Component only | — |
| Agreed performance and accessibility budgets | Axe in E2E | Axe runs in CI | Performance budget: next step |

## Definition of Done status

Boxes are ticked only with the evidence named in [dod.md](../../dod.md). ✔ = evidence in the repository or on GitHub. "Next" = the step that completes the item (see [Next steps](#next-steps)).

| Story | Unit & integration | End-to-end | Docs | Reviewed and merged | Deployed and verified on staging | Ready for production |
| --- | --- | --- | --- | --- | --- | --- |
| US-079 | ✔ | ✔ | ✔ | ✔ | Next | Next |
| US-015 | ✔ | Next: record a real-store run | ✔ | ✔ | Next | Next |
| US-014 | ✔ | Next: record a real-store run | ✔ | ✔ | Next | Next |
| US-072 | ✔ | ✔ | ✔ | ✔ #203; #205 has no recorded approval | Next | Next |
| US-073 | ✔ | Refunds and orders ✔; next: shipping and sizing E2E | ✔ | ✔ | Next | Next |
| US-074 | ✔ | ✔ | ✔ | ✔ | Next | Next |
| US-061 | ✔ | ✔ | ✔ | ✔ | Next | Next |
| US-012 | ✔ | Next: record a real-store run | ✔ | ✔ | Next | Next |
| US-080 | ✔ | ✔ | ✔ | ✔ | Next | Next |
| US-016 | ✔ | "No marker" ✔; next: real-store run for "marker shown" | ✔ | ✔ | Next | Next |
| US-063 | ✔ | ✔ | ✔ | #209 has no recorded approval | Next | Next |

## Clarified acceptance criteria (for the team to adopt)

The clarifications below give every criterion a *Given*, a *When* and one observable *Then*. They also replace terms that cannot be tested ("right away", "immersive", "agreed budgets") with measurable outcomes. The tests listed above already check most of them. The issues are unchanged until the team adopts the text.

| Story | What is clarified | Clarified criteria |
| --- | --- | --- |
| US-012 | "shows that color" is vague for flat tones; criterion 2 has no *When*; "clear message" is not observable | 1. **Given** a product with a 3D model whose colour option includes known metals, **when** I select another metal, **then** the model's material changes to that metal's tone. 2. **Given** I select the option's first value again, **then** the model shows its original material. 3. **Given** I select a value that is not a known metal, **when** the model is shown, **then** it keeps its default look **and** the message "This option cannot be previewed in 3D" is shown |
| US-014 | Criterion 2 has no *When* or device; page zoom not addressed | 1. **Given** a product page with a 3D model on a touch device, **when** I drag one finger on the open viewer, **then** the model rotates. 2. **Given** the same, **when** I pinch on the viewer, **then** the model zooms. 3. **Given** a mouse, **when** I turn the wheel over the viewer, **then** the page scrolls and the model does not zoom |
| US-015 | "right away" is not measurable; criterion 2 has two outcomes | 1. **Given** a product with a 3D model, **when** I open its page, **then** the photo, name and price are shown before any 3D file is requested. 2. **Given** I open the 3D tile, **when** the model is still downloading, **then** a loading indicator shows in the tile. 3. **Given** the model is still downloading, **when** I change an option or press Add to bag, **then** the page responds |
| US-016 | Criterion 2 has no *When* | 1. **Given** a product with a 3D model in its media, **when** its card appears in a listing, **then** the card shows a "3D" marker. 2. **Given** a product without one, **when** its card appears, **then** no marker is shown |
| US-061 | "Lowest", paging and the empty result are missing | 1. **Given** a product with published reviews, **when** I choose Newest, Highest or Lowest, **then** the list reorders **and** the URL keeps the choice. 2. **Given** I choose a star rating, **then** only reviews with that rating are listed **and** the average and count do not change. 3. **Given** no review has that rating, **then** a message says so with a way to clear the filter. 4. **Given** more than ten reviews match, **when** I press Show more, **then** ten more appear and focus moves to the first new one |
| US-063 | "the team receives it" is not observable; criterion 2 has no *When* | 1. **Given** I am on `/feedback`, **when** I send a non-empty message, **then** I see a confirmation **and** one new Store feedback entry with status `new` appears in the Shopify admin. 2. **Given** the message is empty or only spaces, **when** I send it, **then** an error shows next to the field **and** no entry is created. 3. **Given** saving fails, **when** I see the error, **then** my text is kept and I can send again |
| US-072 | Criterion 2 has no *When*; "something it does not know" is vague | 1. **Given** the chat is open, **when** I ask about a product type the catalog has, **then** the answer names matching products **and** shows a card linking to each product page. 2. **Given** the chat is open, **when** I ask about something that is not in the catalog, **then** it says it does not know **and** shows no product card |
| US-073 | Three topics in one criterion; "answers from" is not observable | 1 to 3. **Given** the chat is open, **when** I ask about shipping / returns / sizing, **then** the answer quotes the matching store policy or size guide **and** links to it (one criterion per topic). 4. **Given** I am not signed in, **when** I ask about an order, **then** I am asked to sign in, with a link to the login |
| US-074 | "send my message to the team" has no observable result; two steps in criterion 1 | 1. **Given** the chatbot could not answer, **when** I choose to contact the team, **then** a message form appears. 2. **Given** I submit a valid message, **then** I see a confirmation with the expected reply time **and** a Support message entry appears in the Shopify admin. 3. **Given** the message is empty, **when** I submit it, **then** an error shows and nothing is sent |
| US-079 | "immersive", "clearer, more attractive" are subjective; several compound criteria; budgets "agreed" but not stated; criterion 9 is a regression list | 1. **Given** a product with three or more images on a desktop, **when** the page loads, **then** the first image spans the image area and the others fill rows with no empty cell. 2. **Given** any product, **then** each image appears once, the selected variant's image first and the 3D model second. 3. **Given** I scroll until Add to bag leaves the screen, **then** a compact bar with title, price and Add to bag appears **and** adding from it adds the selected variant. 4. **Given** the page has just loaded, **when** I press Add to bag, **then** the item is added without waiting for an animation. 5. **Given** I change the variant, **then** the lead image, price, availability and the compact bar show that variant. 6. **Given** a product, **then** Details, Materials, Care and Shipping appear only when their data exists. 7. **Given** an image fails to load, **then** the layout closes up without a gap; **given** the 3D model fails, **then** its tile and thumbnail disappear. 8. **Given** reduced motion, **then** the images do not move on scroll. 9. **Given** I move with the keyboard, **then** the focused element is never under the header or the compact bar. 10. **Given** a 375px phone, **then** the page has no sideways scroll **and** every purchase control is at least 44x44 CSS px. 11. **Given** PT or FR, **then** the gallery and section labels are translated. 12. **Given** the lab profiles in product-page.md, **when** the page is measured on staging, **then** it meets the listed budgets (phone LCP no more than 10% above the previous page, desktop LCP ≤ 2.5 s, CLS ≤ 0.02, TBT, JavaScript, image bytes). 13. Existing features still work: one regression check each for personalisation, favourites, fitting room, try-on, care, reviews and related products |
| US-080 | No Given/When/Then; "agreed", "where practical" and "unnecessarily" cannot be tested; no budget set | 1. **Given** hero content in Shopify, **when** I open the homepage, **then** the first slide's heading and link are visible without waiting for an animation. 2. **Given** the hero is playing, **when** I press pause, **then** the slides stop until I press play. 3. **Given** reduced motion, **then** nothing plays automatically **and** manual controls lead to the same links. 4. **Given** JavaScript is off or fails, **then** the static hero and its links work. 5. **Given** a phone, **when** I swipe the hero, **then** the slide changes without sideways page scroll. 6. **Given** a keyboard, **then** every hero control can be reached and used, is at least 44x44 CSS px, and axe reports no serious violation. 7. **Given** PT or FR, **then** the hero's interface text is translated. 8. **Given** a measured page load, **then** the hero heading is the LCP element within a budget the team sets |

## Ready-to-paste DoD evidence for the issues

Paste under each story's "Definition of Done". Each ticked box names its evidence; the others name the step that completes them.

**US-012 (#33)**
```markdown
- [x] Unit & integration tests written and passing: `model3d-color.test.ts`, `Product3dViewer.test.tsx`, `ProductMediaGallery.test.tsx`; CI green on PR #204
- [ ] End-to-End tests written and passing: `3d-viewer.spec.ts` "the 3D model follows the selected metal…" runs against the real store (opt-in; mock.shop has no 3D models); next, record that run
- [x] Documentation updated: `docs/product-page.md` and related docs in PR #204
- [x] Code reviewed by at least one member and merged: approved by @matilde-sousa (2026-12-17) and @beoziel (2026-12-18); merged in PR #204
- [ ] Feature deployed to staging and verified: next, a check on staging
- [ ] Ready for production deployment: waits for the E2E run and the staging check
```

**US-014 (#35)**
```markdown
- [x] Unit & integration tests written and passing: `Product3dViewer.test.tsx`, `ProductMediaGallery.test.tsx`; CI green on PR #200
- [ ] End-to-End tests written and passing: "touch drag rotates the model and pinch zooms it" runs against the real store (opt-in); next, record that run
- [x] Documentation updated: `docs/product-page.md`, `docs/architecture.md`, `docs/testing.md` in PR #200
- [x] Code reviewed by at least one member and merged: approved by @matilde-sousa (2026-12-16); merged in PR #200
- [ ] Feature deployed to staging and verified: next, a check on a phone on staging
- [ ] Ready for production deployment: waits for the E2E run and the staging check
```

**US-015 (#36)**
```markdown
- [x] Unit & integration tests written and passing: `Product3dViewer.test.tsx`, `ProductMediaGallery.test.tsx`; CI green on PR #199
- [ ] End-to-End tests written and passing: two tests in `3d-viewer.spec.ts` run against the real store (opt-in); next, record that run
- [x] Documentation updated: `docs/product-page.md`, `docs/testing.md` in PR #199
- [x] Code reviewed by at least one member and merged: approved by @matilde-sousa (2026-12-16); merged in PR #199
- [ ] Feature deployed to staging and verified: next, repeat the measurements in docs/product-page.md on staging
- [ ] Ready for production deployment: waits for the E2E run and the staging check
```

**US-016 (#37)**
```markdown
- [x] Unit & integration tests written and passing: `model3d.test.ts`, `ProductItem.test.tsx`; CI green on PR #208
- [ ] End-to-End tests written and passing: "no 3D marker" runs in CI; "shows a 3D marker" runs against the real store (opt-in); next, record that run
- [x] Documentation updated: `docs/product-page.md`, `docs/architecture.md`, `docs/testing.md` in PR #208
- [x] Code reviewed by at least one member and merged: approved by @tiagoanoliveira and @beoziel (2026-12-18); merged in PR #208
- [ ] Feature deployed to staging and verified: next, a check on staging
- [ ] Ready for production deployment: waits for the E2E run and the staging check
```

**US-061 (#82)**
```markdown
- [x] Unit & integration tests written and passing: `review-listing.test.ts`, `product-reviews.test.ts`, `ReviewList.test.tsx` and others; CI green on PR #202
- [x] End-to-End tests written and passing: `review-sort-filter.spec.ts` (runs in CI with fixture reviews)
- [x] Documentation updated: `docs/demo-reviews.md`, `docs/testing.md` and others in PR #202
- [x] Code reviewed by at least one member and merged: approved by @matilde-sousa (2026-12-16) and @beoziel (2026-12-17); merged in PR #202
- [ ] Feature deployed to staging and verified: next, a check on staging
- [ ] Ready for production deployment: waits for the staging check
```

**US-063 (#84)**
```markdown
- [x] Unit & integration tests written and passing: `feedback.test.ts`, `feedback-route.test.ts`, `FeedbackPage.test.tsx`; CI green on PR #209
- [x] End-to-End tests written and passing: `feedback.spec.ts` (runs in CI with the fixture store)
- [x] Documentation updated: `docs/feedback.md` and others in PR #209
- [ ] Code reviewed by at least one member and merged: merged in PR #209; no approving review recorded
- [ ] Feature deployed to staging and verified: next, the staging check in docs/feedback.md (a real-store check from a local preview was done on 2026-12-18)
- [ ] Ready for production deployment: waits for review and the staging check
```

**US-072 (#93)**
```markdown
- [x] Unit & integration tests written and passing: `chat-answer.test.ts`, `chat-llm.test.ts`, `chat-question.test.ts`, `api-chat.test.ts`, `ChatWidget.test.tsx`; CI green on PRs #203 and #205
- [x] End-to-End tests written and passing: `chatbot.spec.ts` "real catalog" tests run in CI (flaky on 2026-12-18: passed on retry)
- [x] Documentation updated: `docs/chatbot.md` in PR #203
- [ ] Code reviewed by at least one member and merged: PR #203 approved by @beoziel (2026-12-16); follow-up fix PR #205 has no recorded approval
- [ ] Feature deployed to staging and verified: next, the Gemini check in docs/chatbot.md
- [ ] Ready for production deployment: waits for the staging check
```

**US-073 (#94)**
```markdown
- [x] Unit & integration tests written and passing: `chat-store-info.test.ts`, `chat-intent.test.ts`, `chat-reply.test.ts`; CI green on PR #206
- [ ] End-to-End tests written and passing: refunds and order login covered in `chatbot.spec.ts`; shipping and sizing have no E2E test
- [x] Documentation updated: `docs/chatbot.md` in PR #206
- [x] Code reviewed by at least one member and merged: approved by @tiagoanoliveira and @matilde-sousa (2026-12-17); merged in PR #206
- [ ] Feature deployed to staging and verified: next, a check on staging
- [ ] Ready for production deployment: waits for the E2E tests and the staging check
```

**US-074 (#95)**
```markdown
- [x] Unit & integration tests written and passing: `api-support-messages.test.ts`, `support-message.test.ts`; CI green on PR #206
- [x] End-to-End tests written and passing: `chatbot.spec.ts` "message to the team" (endpoint stubbed)
- [x] Documentation updated: `docs/chatbot.md` (Shopify setup) in PR #206
- [x] Code reviewed by at least one member and merged: approved by @tiagoanoliveira and @matilde-sousa (2026-12-17); merged in PR #206
- [ ] Feature deployed to staging and verified: next, a check on staging
- [ ] Ready for production deployment: waits for the staging check
```

**US-079 (#176)**
```markdown
- [x] Realistic desktop and mobile design approved before implementation: prototype "design approved on 2026-12-10" (closed PR #197, commit 07a3386)
- [x] Unit & integration tests written and passing: `product-page-media.test.ts`, `product-page-options.test.ts`, `product-page-zoom.test.ts` and component tests; CI green on PR #198
- [x] End-to-End tests written and passing: `product-page.spec.ts` with axe
- [x] Documentation updated: `docs/product-page.md` and others in PR #198
- [x] Code reviewed by at least one member and merged: approved by @beoziel (2026-12-12); merged in PR #198
- [ ] Feature deployed to staging and verified: next, repeat the budget measurements on staging
- [ ] Ready for production deployment: waits for the staging check
```

**US-080 (#177)**
```markdown
- [x] Unit & integration tests written and passing: `Homepage.test.tsx`, `HeroEnhancer.test.tsx`, `ProductSlideshow.test.tsx`; CI green on PR #207
- [x] End-to-End tests written and passing: `hero.spec.ts`, `story-banner.spec.ts`, `landing.spec.ts`
- [x] Documentation updated: `docs/home-hero.md` in PR #207
- [x] Code reviewed by at least one member and merged: approved by @beoziel and @tiagoanoliveira (2026-12-18); merged in PR #207
- [ ] Feature deployed to staging and verified: next, the manual checks in docs/home-hero.md
- [ ] Ready for production deployment: waits for the staging check
```

## Next steps

To complete the Definition of Done for these stories:

1. **Deployed-site checks.** Run each story's acceptance criteria on staging (<https://01ma4hjdb2tyagbtpqkanfy1jb-40b7bbb96c8b22547cd9.myshopify.dev/>) and record the date, who and the result in the issue. The checklists already exist in product-page.md (US-079, US-012, US-014, US-015), home-hero.md (US-080), chatbot.md (US-072 to US-074) and feedback.md (US-063).
2. **Real-store E2E run.** Run `3d-viewer.spec.ts` with the store's `.env` and record the result for US-012, US-014, US-015 and US-016.
3. **E2E for shipping and sizing answers** (US-073).
4. **Review of PRs #205 and #209**, which have no recorded approval: a teammate reviews their code and records the review.
5. **Adopt the clarified criteria** and paste the DoD evidence above into the issues.
