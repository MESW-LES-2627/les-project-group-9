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
| Drafted pull request review comments | Haiku | The team member gave the model the changes under review and the points they wanted to raise, and asked it to write clear and polite review comments. They checked each draft against the code and edited or removed it before posting their review. |
| US-079 design phase: prototype, design decisions and baseline measurements of the current product page (closed PR #197, commit `07a3386`) | Claude Code (model as reported in the session) | Asked for a realistic desktop and mobile prototype of the product page, compared with the current page and measured before any production change. The prototype was approved on 2026-12-10. |
| US-079 first implementation: merchant-authored story sections (closed PR #197) | Claude Code (model as reported in the session) | Asked to implement the approved design: a `jeweliette_product_story_section` metaobject and product metafield, a `story:sync` script (dry run by default) with its own `STORY_CONTENT_*` credentials and Admin scopes, and the story layout. Not merged (see below). |
| US-079 redesigned product page from existing data (PR #198) | Claude Code (model as reported in the session) | Asked to build the layout only from data the page already loads, with no new Shopify content, and to stay within the performance and accessibility budgets in [product-page.md](../../product-page.md). |
| US-063 store feedback: read-only check of the `store_feedback` definition and a real-store test from a local preview (PR #209) | Claude Code (model as reported in the session) | Asked to check the definition read-only and, with the team member's explicit authorization, to send one marked test entry and one empty submission from a local preview against the real store (2026-12-18, about 00:44 UTC). |
| Iteration 4 documentation | Claude Code (Claude Opus 5.5, as reported in the session) | Asked to address the Iteration 3 feedback from repository and GitHub evidence only (read-only for GitHub and Shopify), to tick no DoD item without evidence, and to keep team decisions as proposals. Local commits on a documentation branch. |

## Critical assessment

**What worked:**
- **A read-only check before writing to Shopify (US-063).** The team member created the
  `store_feedback` definition by hand in the Shopify admin. Claude Code's read-only check of
  the definition found Storefront access switched on (`PUBLIC_READ`). Because the public
  Storefront token is sent to every browser, that setting would have let anyone list the
  feedback. The team member switched it off and the check was repeated
  ([feedback.md](../../feedback.md), commit `df0db44`).
- **Explicit authorization for real-store writes.** The US-063 test entries were sent only
  after the team member authorised them, and they were marked as tests.
- **Measured design decisions.** The US-079 page was measured against the previous page
  before merging (LCP, CLS, TBT, JavaScript, image bytes)
  ([product-page.md](../../product-page.md#budgets-and-measurements)).

**A concrete miss and the human decision that followed (US-079):**
- **What happened.** The original US-079 story asked for an experience "given a product has
  editorial content configured". The prototype approved on 2026-12-10 followed it with
  merchant-authored story sections. The AI implemented that design in PR #197:
  - a new metaobject model and product metafield;
  - a `story:sync` script with its own credentials and Admin scopes;
  - a layout that needed story content written by hand in Shopify for every product.
- **The human decision.** The team member compared the implementation with the product
  owner's intent, an automatic layout from existing product data, and rejected it. PR #197
  was closed unmerged on 2026-12-11. According to the team member, this was before any
  Shopify write and the branch was kept only as a backup. The gates support this: the sync
  script was a dry run by default and needed its own credentials and an explicit `--write`.
- **What changed in the process.** In the same minute PR #197 was closed (2026-12-11
  12:27 UTC), the US-079 issue was rewritten (issue #176 edit history):
  - the criteria now require "the product's existing images" and a structure "using the
    existing product data, without requiring new content to be authored";
  - the DoD gained "Realistic desktop and mobile design approved before implementation".

  PR #198 then built the page only from existing data, and "nothing is written to Shopify"
  ([product-page.md](../../product-page.md#data-rules)). The lesson: a design approval also
  checks the content workload it creates.
- **Prototype review** *(team member's account; no repository record).* The first redesign
  was judged worse than the current page: a static image mosaic and an over-decorated care
  section. The team member required side-by-side comparisons with the current page,
  scroll-following images and a plainer care section, and chose layout B. The merged page
  has scroll-following images and plain disclosure sections
  ([product-page.md](../../product-page.md#design)).
- **Animation libraries.** The prototype measured GSAP with ScrollTrigger at 43.7 KB gzip
  with no frame improvement on desktop, and Lenis at 6.0 KB with 0 instead of 3 dropped
  frames in a synthetic wheel test. The team did not adopt either. *Source: the session
  report of the US-079 design phase; this measurement is not versioned in the repository.*
  The repository records that GSAP and Lenis were evaluated and not adopted
  ([product-page.md](../../product-page.md)).

**Who reviews AI output** *(proposed, retrospective action 4):* the team member who runs the
tool is responsible for the result, including its tests and documentation. The PR reviewer
reviews AI-assisted changes like any other code. Real-store writes need a team member's
explicit authorization before they run.
