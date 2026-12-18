# Retrospective: Iteration 4

## Results of the Iteration 3 actions

The Iteration 3 retrospective proposed five actions, with owners and targets "to be agreed". Their results, from the PRs, commits and docs:

| Iteration 3 action | Result | Evidence |
| --- | --- | --- |
| Review the 3D viewer against the displayed product image and agree visual acceptance criteria | **Partly done** | US-012 (PR #204) tints the model with the selected metal and documents that the GLB must be modelled in the metal of the colour option's first value ([product-page.md](../../product-page.md)). No visual acceptance criteria or representative product set were agreed or recorded |
| Add an early schema check and a real-store smoke check for new Shopify integration flows | **Partly done** | US-063: a read-only check of the hand-made `store_feedback` definition found Storefront access switched on; it was switched off and the check repeated. A marked test entry and an empty submission were then sent from a local preview against the real store ([feedback.md](../../feedback.md)). US-061: demo reviews seeded after a dry run and read back from the Admin API ([demo-reviews.md](../../demo-reviews.md)). US-079: a read-only check of store data ([product-page.md](../../product-page.md)). Not recorded for the chatbot (US-072 to US-074) or the hero (US-080) |
| Use a content-completion checklist for images, translations and editorial approval | **Not done** | No such checklist was added. The demo review texts were versioned "for approval" (`540ef24`), which covers one content set only |
| Check documentation and Shopify configuration as part of feature review | **Done for documentation, partly for configuration** | All 11 feature PRs after #196 changed files in `docs/`. The Shopify setup is documented for US-063 and US-074 (feedback.md, chatbot.md), but a recorded configuration check exists only for US-063 |
| Investigate the recurring product-page E2E timeouts against a reproducible baseline | **Partly done** | The 3D viewer spec got a timeout that matches its own waits (`0589f6e`) and now waits for the image gate (`1809220`). Vitest timeouts under full parallel load were compared with a clean `origin/main` worktree on 2026-12-11 and recorded ([architecture.md](../../architecture.md#known-issues), issue 25), but not fixed. Two chatbot E2E tests passed only on retry in the last run on `main` |

Iteration 3 puzzles:

- **Feedback:** the Iteration 3 feedback is addressed in this iteration's documents (vision, MVP, increment, CI/CD, verification, testing policy, repository health, AI log).
- **3D review criteria:** still open.
- **Test environment reliability:** partly addressed (see above).
- **Content ownership:** still open; no owner recorded.

## Did well

- **Tests and docs in every feature PR.** All 11 feature PRs after #196 included tests and documentation, and every PR merged in the iteration had green `test` and `e2e` jobs on its last commit.
- **Reviews that added value.** In #202, #203, #204 and #207 the reviewer (beoziel) checked the tests, added missing ones and fixed bugs found while testing.
- **Design before production code for US-079.** A prototype was approved on 2026-12-10, the page was measured against the previous one, and accessibility was scanned with axe ([product-page.md](../../product-page.md)).
- **Controlled Shopify writes.** Demo reviews were seeded with a dry run first and read back. A read-only check found a wrong access setting on `store_feedback` before it could expose data.
- **Reuse.** Ratings, store feedback and support messages share one private metaobject create instead of three.

## Do differently

- **Pull requests for everything on `main`.** 29 non-merge commits between `iter-3` and `7985a67` reached `main` without a PR, including 12 US-079 commits pushed on 2026-12-11 and reverted the same night ([repo-health.md](./repo-health.md)).
- **An approving review before every merge.** PRs #196 (documentation), #205 (chatbot fix) and #209 (US-063) were merged without one. No reason is recorded.
- **Link PRs to their issue.** #209 has no `Closes` reference, so US-063 (#84) is still open.
- **Record staging verification.** No staging check is recorded for any Iteration 4 story, so no "staging verified" box can be ticked ([verification.md](./verification.md)).
- **Do not rely on tests that skip in CI.** The E2E tests for US-012, US-014 and US-015 (and part of US-016) skip on mock.shop, and no run against the store is recorded.
- **Spread the merges.** 10 of the 14 PRs were merged in the last three days (2026-12-16 to 2026-12-18).
- **Board screenshots at the start and the end.** Iteration 3 had only an end-of-iteration screenshot.

## Puzzles

- How do we gate deployments on the tests when Oxygen deploys from a clone on every push ([cicd.md](./cicd.md))?
- How can the 3D and try-on E2E tests run regularly without a real store in CI?
- Should staging have its own Shopify store, given that test data written on staging appears in production?

## Lessons learned

- A closed issue and a green CI run do not show that the Definition of Done is met. Staging checks need their own recorded evidence.
- A skipped test is not a passing acceptance test.
- One store shared by every environment means that testing on staging writes to production data.
- Acceptance criteria written with an observable outcome ("an entry appears in the admin") are easier to test than ones that describe an intention ("the team receives it").

## Proposed actions for the next iteration

Owners and targets: not recorded (they were not supplied when this page was written). Proposals that are not yet agreed by the team are marked.

| # | Action | Rationale | Owner | Target |
| --- | --- | --- | --- | --- |
| 1 | Protect `main`: require a PR, one approval and a green "Tests" check (if the course organisation allows it) | No direct pushes or unreviewed merges | not recorded | not recorded |
| 2 | Record a staging check (date, URL, who, result) in each story before closing it | Honest DoD boxes | not recorded | not recorded |
| 3 | Run the store-dependent E2E tests (3D, try-on) on a schedule against staging or a fixture catalog, and record the result | They skip in CI today | not recorded | not recorded |
| 4 | Take board screenshots at the start and the end of each iteration | Show scope change | not recorded | not recorded |
| 5 | Find the cause of the chatbot E2E flakiness and of known issue 25 using the flaky-test rule | Reliable verification | not recorded | not recorded |
| 6 | Agree 3D visual acceptance criteria and a representative product set (carried over) | Coherent 3D representation | not recorded | not recorded |
| 7 | Use a content-completion checklist (carried over) | Separate working code from finished content | not recorded | not recorded |
| 8 | Gate the Oxygen deployment on "Tests", or document the accepted risk; exclude `HEAD` from the sync; prune stale branches in the clone | Deploy only tested code; remove failing runs | not recorded | not recorded |
| 9 | Decide on the testing-policy proposals (rules 5, 7, 8, 9, 11 and 12 in [testing.md](../../testing.md#testing-policy)) and on the DoD evidence rules ([dod.md](../../dod.md)) | They are proposals, not yet agreed | not recorded | not recorded |
| 10 | Decide on the review policy in [repo-health.md](./repo-health.md#review-policy) (approval before merge, no self-merge without approval, reviewer independence) | Proposal, not yet agreed | not recorded | not recorded |
| 11 | Decide who reviews AI output ([ai-log.md](./ai-log.md)) | Proposal, not yet agreed | not recorded | not recorded |
| 12 | Apply the proposed Given/When/Then rewrites and the DoD evidence to the issues ([verification.md](./verification.md)) | Clear, testable criteria | not recorded | not recorded |

## Board

End of Iteration 4:

![Board at the end of Iteration 4](./board.png)

Start of Iteration 4: `board-start.png` was not taken.
