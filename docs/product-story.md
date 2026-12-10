# Product story: immersive product presentation (US-079)

A shopper can explore a product through a scrolling sequence of merchant-written imagery
and text: the **story layout**. It extends the product page and replaces none of its
purchase features. Without story sections, the product page is the standard page,
unchanged.

> **Status (2026-12-10):** the storefront code, the `story:sync` script and the tests are
> done. **No Shopify write has been made:** the definitions do not exist in the store yet,
> no story section has been created, and staging verification is pending (see
> [Staging verification](#staging-verification)). Design, decisions and the prototype:
> [prototypes/us-079/README.md](prototypes/us-079/README.md).

- [What the shopper sees](#what-the-shopper-sees)
- [Purchase state and existing features](#purchase-state-and-existing-features)
- [Data model in Shopify](#data-model-in-shopify)
- [Merchant workflow](#merchant-workflow)
- [Translations](#translations)
- [The story:sync script](#the-storysync-script)
- [Accessibility and performance budgets](#accessibility-and-performance-budgets)
- [Tests](#tests)
- [Staging verification](#staging-verification)
- [Manual checks](#manual-checks)
- [Code map](#code-map)
- [Known limitations](#known-limitations)

## What the shopper sees

| Situation | Page |
| --- | --- |
| No `jeweliette.story_sections` value, an empty list, every entry invalid, or a failed lookup | **Standard page**, exactly as before: gallery, sticky purchase panel with the accordions. The only change on every product page is the **availability line** under the price ("In stock" / "Sold out") |
| At least one valid section | **Story layout** (below) |

**Story layout ("Atelier column").** Gallery, purchase panel and story are siblings in the
product grid, in that DOM order:

- **Desktop** (≥ 1024px wide and ≥ 720px tall, the `rail-pinned` variant): the story runs
  under the gallery in the left column. The purchase panel spans both rows on the right
  and stays pinned (`sticky`) beside it.
- **Short desktop windows** (≥ 1024px wide, < 720px tall): the panel scrolls normally,
  and the phone purchase bar provides Add to bag.
- **Phones and tablets:** gallery → purchase block → story, one column.
- **Details & care band:** the Description, Details, Shipping, Materials and Care
  accordions move from the panel to a full-width band after the story. Reviews and
  related pieces follow as before.

**Sections** (`components/product/ProductStory.tsx`), in the merchant's order:

| Layout | Rendering |
| --- | --- |
| `text` | Heading (`h2`) and paragraphs |
| `wide_image` | 16:9 image, optional caption, optional heading and text below |
| `image_text` | 4:5 image beside the heading and text from `sm` up (image and text swap sides on alternate sections); stacked on phones |

- Text is plain text: no HTML is parsed, each line of the body is a paragraph.
- Images are lazy, have `width`/`height` (no layout shift) and use the Shopify CDN
  `srcset`.
- **Variant-specific sections** show only while one of their variants is selected
  (matched by variant ID from the same optimistic variant as the price). A variant
  without a section of its own shows only the generic sections. Nothing is substituted.
- **Generic image sections** on a product with more than one colour/finish value show
  "Styling image. The finish shown may differ from your selection." (`product.story.finishNote`).
- **Image failure:** a failed image is removed with its caption and note; the text stays.
  A section left with nothing is removed. This also covers images that failed before
  hydration.
- **Motion:** story images fade from 35% to full opacity as they enter the viewport,
  using CSS scroll-driven animation (`.story-reveal` in `app/styles/tailwind.css`, inside
  `@supports (animation-timeline: view())` and `@media (prefers-reduced-motion:
  no-preference)`). There is no scale, drift, pinning or snapping, no JavaScript, and no
  wheel, touch or scroll handling. Text never animates. Browsers without support and
  reduced-motion users get the static page.

**Phone purchase bar** (`components/product/PurchaseBar.tsx`, `lib/use-purchase-bar.ts`),
story layout only:

- It appears **after the main Add to bag button has scrolled up past the header**, and
  hides when the button comes back. An `IntersectionObserver` observes the button; scroll
  position is never read or changed by scroll handlers.
- It shows the price, the variant name and Sold out, and a second **submit button of the
  same Add to bag form**, inside the same allergen guard.
- It never covers content or focus:
  - while it shows, the page gets bottom padding equal to its height, and
    `scroll-padding-bottom` (height + 16px);
  - when keyboard focus lands on a control behind it, that control is scrolled clear,
    after the browser's own focus scrolling;
  - dialogs (allergen warning, Personalize, cart drawer, ring-size help) sit above it
    (bar `z-45`; dialogs `z-50` to `z-100`) and are left alone.
- Hidden (`invisible`), it is out of the tab order and the accessibility tree. It never
  shows where the panel is pinned (`rail-pinned:hidden`, and the hook checks
  `RAIL_PINNED_MEDIA`).

## Purchase state and existing features

There is **one variant state**: the URL, read through `useOptimisticVariant`. Price,
availability, the gallery's variant image, try-on, the fitting-room button, the bar and
the visible story sections all derive from that one value. `ProductForm` keeps its single
plain Add to bag `CartForm` (the bar's button belongs to it) and its Personalize form.
Favourites, fitting room, try-on, the 3D viewer, customization, care and reviews are the
same components as before. Only the place of the accordions changes, and only in the
story layout.

## Data model in Shopify

Created by `npm run story:sync -- --write` (see below) or by hand with the same keys.
Constants: `app/lib/product-story/model.ts`; Admin inputs: `definitions.ts`.

**Metaobject definition `jeweliette_product_story_section`** ("Product story section"),
merchant-owned:

- Storefront access `PUBLIC_READ`.
- Capabilities **Translatable** and **Publishable**; draft/active is the per-section
  on/off switch.
- No online-store capability: it is not a page, and not a page builder.

| Key | Type | Rule |
| --- | --- | --- |
| `title` | Single line text, required | Admin label only |
| `layout` | Single line text, required, choices `text` / `wide_image` / `image_text` | Unknown value → section dropped |
| `heading` | Single line text, max 90 | Optional |
| `body` | Multi-line text, max 700 | Optional; plain text |
| `image` | File (images only) | Required for `wide_image` and `image_text`, or the section is dropped |
| `image_alt` | Single line text, max 250 | Required with an image, or the section is dropped |
| `caption` | Single line text, max 160 | Optional |
| `variants` | List of product variants, max 50 | Empty: generic section. Set only when the image really shows those variants |

**Product metafield `jeweliette.story_sections`** ("Story sections"): list of metaobject
references limited to that type, at most 8, `PUBLIC_READ`, pinned on the product page.
The list order is the display order. One section can be used by several products.

The storefront re-checks every rule (`parseProductStory()` in
`app/lib/product-story/story.ts`): it cuts text to the limits, ignores duplicates, shows at
most 8 sections, and never renders HTML.

## Merchant workflow

1. **Content → Metaobjects → Product story section → Add entry.** Give it a title (for
   the admin only), a layout, the heading/body, and for image layouts an image with its
   alt text. Use only facts about the product that are true and approved; the
   storefront adds none.
2. **Variant-specific images:** fill *Only for these variants* only when the image shows
   exactly those variants. Leave it empty otherwise. The storefront then adds the "finish
   may differ" note on multi-finish products.
3. **Products → the product → Story sections** (pinned metafield): pick the sections and
   drag them into order.
4. **Disable:** set the section's status to *Draft* (hidden on every product), or remove
   it from one product's list. **To verify on staging:** that the Storefront API omits
   draft entries of a publishable type.
5. **Remove the story:** clear the metafield. The standard page returns.

## Translations

UI strings: `product.inStock`, `product.detailsAndCare`, `product.story.label`,
`product.story.finishNote` and `product.purchaseBar`, in EN, PT and FR.

Section texts (heading, body, caption, image alt text) are Shopify content: translate
them in **Translate & Adapt → Metaobjects**. The Storefront API returns the primary
language (English) for untranslated fields, so a section can mix languages field by
field, as care profiles can. The alt text is a section field so it is translated with
the section.

## The story:sync script

```bash
npm run story:sync              # dry run (default): reads only, writes nothing
npm run story:sync -- --write   # creates the missing definitions (only with approval)
```

- Creates **only** the two definitions above. It never updates or deletes, creates no
  sections, uploads no files and assigns nothing. Rerunning it is safe.
- It stops without writing if an existing definition differs from the model: missing or
  wrong field types, no storefront access, not translatable, no draft/active status, or
  a metafield that does not point at the type.
- **Environment:** `PUBLIC_STORE_DOMAIN` (must be `*.myshopify.com`),
  `STORY_CONTENT_CLIENT_ID`, `STORY_CONTENT_CLIENT_SECRET` (local `.env` only; never in
  Oxygen, never `PUBLIC_`). No other credentials are read.
- **App:** a new Dev Dashboard app, installed on the store, with exactly these Admin
  scopes: `read_metaobject_definitions`, `write_metaobject_definitions`, `read_products`,
  `write_products`. A dry run lists the granted scopes and warns about missing ones; a
  write run stops on them.
- Shared plumbing: `scripts/admin-script.ts` (domain check, token exchange, safe errors).

## Accessibility and performance budgets

Approved 2026-12-10. Baseline (standard page, before US-079): local preview measurements
in [prototypes/us-079/README.md](prototypes/us-079/README.md#baseline-measurements).

| # | Budget | How it is verified | Status |
| --- | --- | --- | --- |
| P1 | LCP ≤ baseline + 100 ms (phone 4× CPU, 150 ms / 1.6 Mbps, cold) | `npm run test:staging:story` with `STORY_BASELINE_PRODUCT` | Pending staging |
| P2 | Gate release ≤ baseline + 100 ms | Same | Pending staging |
| P3 | CLS ≤ 0.02 over a full scroll | Staging spec | Pending staging |
| P4 | Route JS ≤ +3 KB gzip; 0 KB for motion | Build output | **Met:** `products._handle` 13.6 KB gz (was 11.7 KB; +1.9 KB); motion is CSS only |
| P5 | Story images lazy; ≤ 200 KB each at phone width | Staging spec | Lazy loading covered by component tests; sizes pending staging |
| P6 | Frames > 50 ms ≤ baseline + 2; long-task blocking ≤ baseline + 50 ms | Staging spec (blocking), manual (frames) | Pending staging |
| P7 | Price, availability, image and sections change together, ≤ 200 ms | Component tests (same render); latency on staging | Consistency covered; latency pending |
| A1 | Purchase controls reachable by Tab; focus never moved on scroll | Component tests (story has no focusable elements), staging spec, manual | Pending staging |
| A2 | No focused element hidden by the header or the bar | Staging spec, `ProductForm` tests (focus clearance), manual | Pending staging |
| A3 | Reduced motion: no story animation | Staging spec, manual | Pending staging |
| A4 | No horizontal overflow (320/360/390px, 200% zoom) | Staging spec (current viewport), manual | Pending staging |
| A5 | WCAG A/AA axe scan: no violations | `tests/e2e/product-story.spec.ts` (standard page), staging spec (story layout) | See [Tests](#tests) |
| A6 | Screen readers, contrast, touch | Manual | Pending staging |

## Tests

| Kind | File | Covers |
| --- | --- | --- |
| Unit | `tests/unit/product-story.test.ts` | Parsing, layouts, alt text required, limits, duplicates, max 8, variant visibility, finish note |
| Unit | `tests/unit/product-story-definitions.test.ts` | Definition inputs, existing-definition checks, plan, scopes |
| Unit | `tests/unit/sync-product-story-model.test.ts` | Script: own credentials only, dry run writes nothing, scopes, create order, rerun safety, mismatch stop, no update/delete/entry/file mutation |
| Component | `tests/components/product/ProductStory.test.tsx` | Region, order, alt, captions, no focusable elements, finish note, image failure (also before hydration), CSS-only fade class |
| Component | `tests/components/product/ProductPage.test.tsx` | Loader parse, standard page unchanged, story layout order, band, variant-specific sections, availability line |
| Component | `tests/components/product/ProductForm.test.tsx` | Bar: not on the standard page, appears only after the button has passed, never where pinned, same form and guard, allergen warning, Sold out, space reservation, focus clearance, dialogs untouched |
| E2E (CI, mock.shop) | `tests/e2e/product-story.spec.ts` | Standard page unchanged, availability matches the button, Back after a variant change, WCAG A/AA scan (desktop and phone) |
| Staging (opt-in) | `tests/staging/product-story.staging.spec.ts` | Story present (fails if not), Add to bag before scrolling, image budget, CLS, reduced motion, focus never hidden, phone bar, overflow, WCAG A/AA, P1/P2/P6 against a baseline product |

CI cannot reach a store with story sections (mock.shop has none), so the story layout is
covered deterministically by the component tests and in a browser by the staging spec.

## Staging verification

Not run yet: the definitions, sections and images do not exist in the store.

1. With approval: `npm run story:sync` (dry run), then `npm run story:sync -- --write`.
2. The product owner provides images and texts. Create the sections (above) on a product
   with several images, preferably `customizable-round-signet-ring` (the one product with
   a 3D model; 2 images, customization) or `teardrop-pave-necklace` (6 images, 2 colours).
   Missing assets or alt texts are reported, not invented.
3. Deploy the branch to staging, then:

   ```powershell
   $env:STAGING_URL = "https://<staging storefront>"
   $env:STORY_STAGING_PRODUCT = "<handle with sections>"
   $env:STORY_BASELINE_PRODUCT = "<comparable handle without sections>"
   npm run test:staging:story
   ```

4. Do the [manual checks](#manual-checks) and record both here.

| Date | Store / URL | Product | Result |
| --- | --- | --- | --- |
| — | — | — | Pending |

## Manual checks

Automation cannot prove these. Run them on staging, on a real phone and a desktop:

1. **Keyboard:** from the address bar, Tab through the page. Every control is reachable in
   order (gallery → title actions → options → Add to bag → Personalize → try-on → band →
   reviews); the focus outline is always fully visible, never under the header or the
   bar; scrolling never moves focus.
2. **Touch:** scroll the story with a finger, fast and slow. Nothing snaps, pins or
   delays; the bar appears only after the main Add to bag has gone above the header and
   hides when it comes back; its button is easy to hit.
3. **Reduced motion:** turn on *Reduce motion* (iOS/macOS) or *Show animations: off*
   (Windows/Android). The images appear without fading; nothing else changes.
4. **Sticky content:** with the bar visible, open the allergen warning (set an allergy
   that matches the product), Personalize, the cart drawer and the ring-size help. Each
   is fully visible above the bar. The header never covers a focused control.
5. **Variants:** switch variants. Price, availability, gallery image and variant-specific
   sections change together; Back leaves the product.
6. **Failure:** block one story image (devtools → Network → block request URL) and
   reload. The image disappears, its text stays, and purchase works.
7. **Screen reader** (VoiceOver iOS, NVDA + Chrome): the story is announced as "About
   this piece"; images read their alt text; the bar is announced once as "Purchase
   shortcut".
8. **Zoom:** 200% browser zoom at 1280px and a 320px-wide window: no sideways scrolling,
   nothing overlaps.
9. **Languages:** PT and FR: the UI strings are translated; untranslated section text
   falls back to English without breaking the layout.

## Code map

| File | Role |
| --- | --- |
| `app/lib/product-story/model.ts` | Type, metafield and field keys, layouts, limits (no imports; shared with the script) |
| `app/lib/product-story/story.ts` | Storefront fragment, `parseProductStory()`, `visibleStorySections()`, `storyNeedsFinishNote()` |
| `app/lib/product-story/definitions.ts` | Admin inputs, existing-definition checks, plan, scopes |
| `app/lib/use-purchase-bar.ts` | Bar visibility, space reservation, focus clearance |
| `app/components/product/ProductStory.tsx` | Story sections and image failure |
| `app/components/product/PurchaseBar.tsx` | The fixed bar (presentation) |
| `app/components/product/ProductForm.tsx` | Renders the bar's button in the same Add to bag form and guard |
| `app/components/product/ProductDetailsAccordions.tsx` | The accordions, shared by the panel (standard) and the band (story) |
| `app/components/product/product-page-layout.ts` | Panel classes, story placement, `RAIL_PINNED_MEDIA` |
| `app/routes/products.$handle.tsx` | Query, loader parse, layout switch, availability line |
| `app/styles/tailwind.css` | `rail-pinned` variant, `.story-reveal` fade |
| `app/graphql/admin/ProductStory.ts`, `scripts/sync-product-story-model.ts` | `story:sync` |

## Known limitations

- **Draft entries:** that the Storefront API omits draft entries of a publishable type is
  expected, not yet verified on this store (staging step).
- **No browser test of the story layout in CI.** mock.shop has no sections; see
  [Tests](#tests).
- **Fade support:** CSS scroll-driven animations run in Chromium browsers today. Elsewhere
  the images are simply static, as intended.
- The script creates definitions only. Sections, images and assignments are made by the
  merchant in the admin (no `write_files` scope is requested).
- The product description is still rendered with `dangerouslySetInnerHTML` (unchanged,
  pre-existing). Story text is plain text.
- **Footer contrast (pre-existing, not fixed here):** the axe WCAG AA scan flags the
  shared footer's copyright line (`text-white/45` in `components/layout/Footer.tsx`) for
  colour contrast. It is site-wide and outside this story, so the product page scans cover
  `#main-content`. It needs its own fix.
- **Target size:** the WCAG 2.2 scan also found the product-card colour swatches (shown in
  "You may also like") at 14px with 7px gaps. Per the approved scope (fix what fails the
  24px minimum), each swatch link now has a 24×24px hit area around the same dot
  (`ProductItem.tsx`). Other targets below 44px stay with US-048.
