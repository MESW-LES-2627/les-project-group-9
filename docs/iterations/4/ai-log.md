# AI log - Iteration 4

> **Draft.** This lists AI usage that can be identified from the available evidence. It is
> not necessarily a complete record of every team member's usage; team members should add
> their own entries.
>
> Team members who used AI tools in Iteration 4 and are not listed below are invited to add
> their rows (task, tool, prompt summary) before the `iter-4` tag.

| Task | LLM / tool | Prompt summary |
| --- | --- | --- |
| Improved the tests | Opus 5.5 | The team member reviewed the existing tests, found which behaviours were missing checks, and gave the model specific instructions for each gap, naming the cases to add. They then reviewed the proposed tests, checked that they matched the expected behaviour, and confirmed that the full suite (unit, component and end-to-end) still passed before keeping the changes. |
| Drafted pull request review comments | Haiku | The team member gave the model the changes under review and the points they wanted to raise, and asked it to write clear and polite review comments, then checked each draft against the code. What was posted is not recorded: the Iteration 4 PRs have no inline review comments, and four reviews have a written summary (#202, #203, #204, #207). |
| US-079 design phase: prototype, design decisions and baseline measurements of the current product page (closed PR #197, commit `07a3386`) | Claude Code (model as reported in the session) | Asked for a realistic desktop and mobile prototype of the product page, compared with the current page, with measurements before any production change. The prototype was approved on 2026-12-10. |
| US-079 first implementation: merchant-authored story sections (closed PR #197) | Claude Code (model as reported in the session) | Asked to implement the approved design. This added a `jeweliette_product_story_section` metaobject and a product metafield, a `story:sync` script with its own `STORY_CONTENT_*` credentials and Admin scopes, and the story layout. Not merged (see the critical assessment). |
| US-079 redesigned product page from existing data (PR #198) | Claude Code (model as reported in the session) | Asked to build the layout only from data the page already loads, with no new Shopify content, and to keep within the performance and accessibility budgets recorded in [product-page.md](../../product-page.md). |
| US-063 store feedback: read-only check of the `store_feedback` definition and a real-store test from a local preview (PR #209) | Claude Code (model as reported in the session) | Asked to check the definition read-only before any write and, only with the team member's explicit authorization, to send one marked test entry and one empty submission from a local preview against the real store (2026-12-18, about 00:44 UTC). |
| Iteration 4 documentation: vision, MVP, increment, CI/CD, verification, testing policy, retrospective, repository health, this log and the claim | Claude Code (Claude Opus 5.5, as reported in the session) | Asked to address the Iteration 3 feedback from repository and GitHub evidence only (read-only for GitHub and Shopify), to mark missing facts "not recorded" or "not verified", to tick no DoD item without evidence, and to keep team decisions as proposals. Local commits on a documentation branch; no push. |

## Critical assessment

**What worked:**
- **A read-only check before writing to Shopify (US-063).** The team member created the
  `store_feedback` definition by hand in the Shopify admin. Claude Code's read-only check of
  that definition found Storefront access switched on (`PUBLIC_READ`). Because the public
  Storefront token is sent to every browser, anyone could have listed the feedback. The team
  member switched it off and the check was repeated ([feedback.md](../../feedback.md),
  commit `df0db44`).
- **Real-store writes only with explicit authorization.** The US-063 test entries were sent
  from a local preview only after the team member authorised it, and were marked as tests.
- **Measured design decisions.** The US-079 page was measured against the previous page
  before merging (LCP, CLS, TBT, JavaScript, image bytes), and the one budget it missed (the
  JavaScript target, within its ceiling) is stated rather than hidden
  ([product-page.md](../../product-page.md#budgets-and-measurements)).

**What needed caution (concrete misses and the human decisions that followed):**
- **US-079: an implementation that added work in Shopify.**
  - **What the repository shows.** The prototype approved on 2026-12-10 already included
    merchant-authored story sections. The AI then implemented them (closed PR #197): a new
    metaobject model, a `story:sync` script, and its own credentials and Admin scopes. Each
    product's story would have had to be written and maintained by hand in Shopify. PR #197
    was closed unmerged on 2026-12-11. PR #198 builds the page only from existing data;
    "nothing is written to Shopify" ([product-page.md](../../product-page.md#data-rules)).
  - **Team member's account (no repository record).** After the implementation, the team
    member compared it with the product owner's intent: an automatic layout from existing
    data. They rejected the branch before any Shopify write and kept it only as a backup. (It
    survives only in the deployment clone, because the sync never deletes branches.) They
    then restarted from the design, requiring explicit approval before the production page
    changed. So the rejection came after an implementation of an approved design, not before
    it. The lesson is that design approval did not check the operating cost of the content
    model.
- **US-079 prototype quality** *(team member's account, no repository record).* The first
  redesign was judged worse than the current page: a static image mosaic and an
  over-decorated care section. The team member required side-by-side comparisons with the
  current page, scroll-following images and a plainer care section, and chose layout B. The
  merged page has scroll-following images and plain disclosure sections
  ([product-page.md](../../product-page.md#design)).
- **Animation libraries.** The prototype measured GSAP with ScrollTrigger at 43.7 KB gzip
  with no frame improvement on desktop, and Lenis at 6.0 KB with 0 instead of 3 dropped
  frames in a synthetic wheel test. The team did not adopt either. *Source: the session
  report of the US-079 design phase; this measurement is not versioned in the repository.*
  The repository records only that GSAP and Lenis were evaluated and not adopted
  ([product-page.md](../../product-page.md)).

**Who reviews AI output** *(proposal, not yet agreed by the team; retrospective action 11):*
the team member who runs the tool is responsible for the result, including tests and
documentation, and the PR reviewer reviews AI-assisted changes like any other code. Real-store
writes need the explicit authorization of a team member before they run.
