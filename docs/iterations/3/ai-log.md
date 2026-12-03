# AI log - Iteration 3

> **Draft.** This lists AI usage that can be identified from the available evidence. It is
> not necessarily a complete record of every team member's usage; team members should add
> their own entries.

| Task | LLM / tool | Prompt summary |
| --- | --- | --- |
| US-044 Journal blog: Hydrogen blog and article routes, safe HTML rendering with layout blocks and image placeholders, Journal article content, and the Shopify article and image scripts (`blog:sync`, `blog:images`, `blog:checklist`) (PR #182) | Claude Code (model as reported in the session) | Asked to keep strictly to the scope of US-044 and to inspect the existing code before changing anything. Article bodies were to be rendered safely, without injecting untrusted HTML. The scripts were to be dry runs by default, create articles unpublished, and write to Shopify only after explicit approval of each `--write` run. No brand facts were to be invented. |
| Journal article drafts and image prompts (`content/blog/journal/`) | Claude Code (model as reported in the session) | Asked to write original English articles for the Journal, with cautious wording for general jewelry history, styling and care advice, and a `review_notes` list of claims for a person to check. Each article was to define its image slots (position, layout and ratio), alt text and an image-generation prompt for generic, unbranded jewelry with no text, logos or watermarks. |
| Journal article images and gemstone images | Gemini | Asked to generate the images from prompts prepared by the team or with Claude Code; the Journal prompts are in the article files. The Journal images follow the file names in the generated checklist (`content/blog/journal/images/README.md`); uploaded images are recorded in `content/blog/journal/images/manifest.json`, and slots without an image keep their placeholder. The image files themselves are not versioned. |
| `blog:images` bug fix: diagnosis and repair of the `fileStatus` query error | Claude Code (model as reported in the session) | Asked to find why the image upload failed with "Field 'fileStatus' doesn't exist on type 'Node'" after the first upload and to fix it within US-044. The fix reads file fields through `File` and `MediaImage` fragments, reuses or waits for files already in Shopify instead of uploading duplicates, and makes the test fake reject fields outside a fragment as Shopify does. |
| US-076 Trending page: dedicated `/trending` route, shared collection listing and sort options, empty, missing and error states, the Trending navigation fix (BUG-001), tests and documentation (PR #194) | Claude Code (model as reported in the session) | Asked to build the Trending page from the editorial collection managed in Shopify, reusing the existing collection listing instead of duplicating it, with distinct states for an empty selection, a missing collection and a loading error, and to fix the Trending link in the fallback menu. Translated messages (EN, PT, FR), unit, component and E2E tests and documentation were part of the request. |
| US-077 care instructions: care profile model (metaobject and metafield definitions), care profile content, product assignments, the product-page care section, the `care:sync` script, tests and documentation (PR #195) | Claude Code (model as reported in the session) | Asked to show only approved care instructions, with a general fallback and a contact message when none is approved. `care:sync` was to be a dry run by default, only create (never update or delete), and create profiles unapproved; every Shopify write needed explicit approval. The profile texts were to be approved by the team member before use and documented as AI-assisted and not manufacturer-certified. |
| Improved test coverage across the existing test suites | Opus 5.5 | The team member reviewed the existing tests, identified which areas were missing checks and what was needed, and gave the model specific instructions for each gap, for example strengthening coverage in steps 4 and 5 by adding particular cases. They then reviewed the proposed tests, checked that they matched the expected behaviour, and confirmed that the full suite (unit, component and end-to-end) still passed before keeping the changes. |
| Implemented small design features | Opus 5.5 | The team member asked the model to apply React design patterns so that the result stayed faithful to the provided design. The design was created by the team member or refined step by step through prompts, adjusting layout, spacing and component structure. Each change was compared with the original design, and corrections were requested until the interface was consistent with the plan. |
| Drafting this AI log and reviewing the maintained documentation | Claude Code (Claude Opus 5.5, as reported in the session) | Asked to rework this file into the iteration 2 format from repository evidence (branches, PRs, commits, docs and scripts), without inferring AI usage from commit style, tests or authorship and without copying full prompts. Corrections to the other documents were to be proposed for approval rather than applied. Work was on a documentation branch from the latest `main`, with one local commit and no push. |

## Critical assessment

**What worked:**
- **Approval gates for Shopify writes.** The Journal and care scripts are dry runs by default
  and write only with `--write` after approval. Journal articles are created unpublished, and
  care profiles are created unapproved; the store admin approved them in Shopify before they
  are shown ([care.md](../../care.md)).
- **Reviewable content.** Each Journal article carries `review_notes` for claims a person must
  check, and the care texts are documented as AI-assisted and not manufacturer-certified, so
  the content is not presented as verified fact.

**What needed caution:**
- **Test fakes can hide real API errors.** The `blog:images` polling query passed the tests
  against the fake Shopify but failed on the real Admin API after the first upload; the fix
  also made the fake stricter (commit `7a14ca5`).
- **Review still found defects.** Before PR #182 was merged, a teammate fixed how the safe
  HTML parser closes implied `</p>` and `</li>` tags (commit `f3e76ad`).
- **Content was only partly completed.** Of the 60 Journal image slots, 29 had uploaded images
  when the upload was recorded (commit `e29ac7e`); the rest still show placeholders.
