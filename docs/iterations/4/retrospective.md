# Retrospective: Iteration 4

## What went well

- **Eleven stories delivered.** US-079, US-015, US-014, US-072, US-073, US-074, US-061, US-012, US-080, US-016 and US-063 were delivered in 11 merged PRs. All 68 MVP stories are closed, including the eight moved from Post-MVP into the MVP this iteration ([backlog.md](./backlog.md)).
- **Tested increment.** E2E tests grew from 131 to 208 (+77, against +28 in Iteration 3), and those passing in CI from 106 to 179. Vitest tests grew from 1,755 to 2,388, and line coverage rose from 93.25% to 94.30%. Every merged PR had green `test` and `e2e` jobs ([increment.md](./increment.md#growth-in-iteration-4-compared-with-iteration-3)).
- **More custom code than in Iteration 3.** +7,208 lines of application code (Iteration 3: +5,635), 3 new routes (`/feedback` and the JSON endpoints `/api/chat` and `/api/support-messages`) and 3 new content commands (`demo-reviews:seed`, `demo-reviews:remove`, `demo-reviews:field`).
- **Reviews that test the change.** 9 of the 11 PRs were approved by another member before merge, 5 by two reviewers. In four PRs the reviewer added missing tests and fixed bugs ([repo-health.md](./repo-health.md)).
- **Documentation with every change.** All 11 PRs updated `docs/`, and the documentation grew by 1,590 lines (Iteration 3: +1,315). The new and updated docs cover:
  - the product page (product-page.md);
  - the chatbot (chatbot.md);
  - store feedback (feedback.md);
  - demo reviews (demo-reviews.md);
  - the homepage hero (home-hero.md).
- **Design before production code (US-079).** The team approved a realistic prototype before changing the product page, then measured the redesign against the previous page for LCP, CLS, TBT, JavaScript and image bytes, and checked accessibility with axe ([product-page.md](../../product-page.md)).
- **Safe work with the real store.** The team adopted the following practices:
  - dry runs before any write;
  - explicit approval for each write run;
  - versioned texts and a removal manifest for the demo reviews;
  - a read-only check of the `store_feedback` definition, which found a public-access setting that was then switched off;
  - marked test entries;
  - E2E fixture builds that never write to a store.

## Results of the Iteration 3 actions

| Iteration 3 action | Result | Evidence |
| --- | --- | --- |
| Review the 3D viewer against the displayed product image and agree visual acceptance criteria | **Done and continuing** | US-012 (#204): the model shows the selected metal, with acceptance criteria in issue #33. Covered by `model3d-color.test.ts`, `Product3dViewer.test.tsx` and the E2E test "the 3D model follows the selected metal and returns to its own material". The modelling rule for GLB files is documented in [product-page.md](../../product-page.md). Continuing: a representative product set for visual review |
| Add an early schema check and a real-store smoke check for new Shopify integration flows | **Done and continuing** | US-063: read-only check of the `store_feedback` definition, then one marked test entry and one empty submission from a local preview against the real store on 2026-12-18 ([feedback.md](../../feedback.md)). US-061: the `submitted_at` field checked through the API before the seed, and every record read back after it ([demo-reviews.md](../../demo-reviews.md)). Continuing: the same checks for the chatbot's support messages |
| Use a content-completion checklist for images, translations and editorial approval | **Done and continuing** | Demo reviews (US-061) follow a step list that covers all three:<br>- texts versioned for approval (`540ef24`);<br>- a test that fixes the approved numbers and languages;<br>- claim words rejected by the scripts;<br>- explicit approval before the write;<br>- a manifest for exact removal (`fcd169b`, [demo-reviews.md](../../demo-reviews.md)).<br>Continuing: the same list for the Journal images |
| Check documentation and Shopify configuration as part of feature review | **Done and continuing** | All 11 PRs updated `docs/`. The Shopify setup is documented for US-063 and US-074 ([feedback.md](../../feedback.md), [chatbot.md](../../chatbot.md)), and the `store_feedback` configuration was checked before use. Continuing: a configuration check for every new Shopify definition |
| Investigate the recurring product-page E2E timeouts against a reproducible baseline | **Done and continuing** | The 3D viewer spec timeout was traced to a 30 s test limit shorter than its own 60 s wait and fixed (`0589f6e`), and the spec now waits for the image gate (`1809220`). Vitest timeouts under full parallel load were compared with a clean `origin/main` worktree and recorded ([architecture.md](../../architecture.md#known-issues), issue 25). Continuing: two chatbot E2E tests that passed on retry on 2026-12-18 |

## Lessons learned

- A design approval should include the content workload. The first US-079 implementation followed an approved design that needed hand-written content in Shopify. The team replaced it with a layout built from existing data. According to the team member, this happened before any store write; the approach's sync script was a dry run by default ([ai-log.md](./ai-log.md)).
- A read-only check of a hand-made Shopify definition is cheap and catches settings that tests cannot see.
- Observable acceptance criteria ("an entry appears in the admin") are easier to test and verify than intentions ("the team receives it").
- One store shared by every environment means that test data written on staging is visible in production. Mark and remove test entries.

## Puzzles

- How can the store-dependent E2E tests (3D, try-on) run regularly without a store in CI?
- Should staging have its own Shopify store?

## Next steps

| # | Action | Rationale | Owner | Target |
| --- | --- | --- | --- | --- |
| 1 | Record a deployed-site check for each story (date, URL, who, result) and tick the DoD boxes with the evidence in [verification.md](./verification.md) | Turns the existing test evidence into verified stories | [FILL: owner] | [FILL: date] |
| 2 | Run the store-dependent E2E tests (3D, try-on) against the real store before closing such stories, and record the run | They skip on mock.shop in CI | [FILL: owner] | [FILL: date] |
| 3 | Adopt the review policy: every change through a PR, an approval by another member before every merge | 9 of 11 PRs had a recorded approval; reach 11 of 11 | [FILL: owner] | [FILL: date] |
| 4 | Decide on the proposals: the testing policy rules, the DoD evidence column, the Given/When/Then rewrites and the review of AI output | Agreed rules can be applied and checked | [FILL: owner] | [FILL: date] |
| 5 | Take a board screenshot at the start and the end of each iteration | Shows scope change during the iteration | [FILL: owner] | [FILL: date] |

**Improvement backlog** (no owner yet):
- branch protection on `main`;
- making the Oxygen deployment wait for the tests;
- excluding `HEAD` from the sync and pruning stale clone branches;
- scheduled store-dependent E2E runs;
- a build step in CI;
- a separate staging store;
- visual criteria for 3D with a representative product set;
- the cause of the chatbot E2E retries.

## Board

End of Iteration 4:

![Board at the end of Iteration 4](./board.png)
