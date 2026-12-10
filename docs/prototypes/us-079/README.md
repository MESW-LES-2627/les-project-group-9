# US-079 design proposal and prototype: immersive product presentation

> **Status: design approved on 2026-12-10** with the decisions in [§10](#10-decisions-approved-2026-12-10),
> which override the proposal text where they differ. The production implementation is
> documented in [../../product-story.md](../../product-story.md). This folder is the design
> reference only: nothing in it is production code, and it meets no acceptance criterion
> or Definition of Done item by itself. The prototype was updated to the approved motion
> (fade only) and phone-bar rule (after the main button has scrolled away).
>
> **Fixture content.** The prototype's product ("Fixture Earrings"), variants, prices,
> availability, headings, body text, captions and alt texts are invented stand-ins. Its
> images are the repository's local Journal images (`content/blog/journal/images/`,
> git-ignored). They are generic AI-generated still lifes. They do **not** show a
> Jeweliette product or the variant they are attached to. Alt texts describe what each
> image visibly shows (checked by looking at it, not taken from its file name).

## Viewing the prototype

Static HTML/CSS/JS, no build step and no dependency:

```powershell
# from the repository root
start docs\prototypes\us-079\frames.html   # desktop (1280×800 at 62%) and phone (390×844) side by side
start docs\prototypes\us-079\index.html    # the page itself; resize the window or use devtools device mode
```

- The images load only if `content/blog/journal/images/` holds the Journal image files. Without them every
  story image fails, which shows the missing-image behaviour everywhere.
- The bar at the top switches state, which is mirrored in the URL so views can be reproduced:
  - `?content=none` shows today's page with no editorial content;
  - `?motion=reduced` forces the static version (the system "reduce motion" setting also works);
  - `?fail=1` breaks the wide image;
  - `?variant=a|b|c`: A has a variant-specific section, B has none, C is sold out.
- Scroll-linked motion needs a browser with CSS scroll-driven animations (current
  Chrome/Edge). Other browsers show the static version, which is the intended fallback.

## 1. Recommended direction: "Atelier column"

Keep today's two-column product page and its purchase panel. Turn the left column into a
**story stream**: the existing gallery comes first, followed by merchant-written sections
that alternate image and text. On desktop the purchase panel stays pinned beside the
stream, so price, variant, Add to bag and the existing actions are always one glance
away. Without editorial content the page is exactly today's.

Rationale:

- **It extends the page and replaces nothing.** `ProductGallery`, `ProductForm`, the
  favourites and fitting-room buttons, try-on, care and reviews stay the same components
  in the same order. There is no second variant state and no second cart form.
- **It uses the current visual language.** It uses the Playfair display headings,
  11px uppercase eyebrow labels, hairline rules, cream/paper surfaces and 4:5 frames
  already used by the product page and the Journal (`SafeHtml` figures).
- **Motion is decoration only.** Images ease in with native CSS scroll-driven animations
  (`animation-timeline: view()`). Nothing is pinned or snapped, and nothing listens to
  wheel or touch events. Text is never animated, and images start at partial opacity, so
  nothing is ever hidden waiting for an animation.
- **It costs almost no JavaScript.** It adds no motion library. The only new client logic
  is filtering sections by variant, removing images that fail, and one
  `IntersectionObserver` for the phone bar.

Alternative considered and **not** recommended: full-width chapters with a pinned hero
and scroll-scrubbed image sequences. They need long pinned sections, they push the purchase
panel out of view (or need a duplicate one), and they would need GSAP or a similar
library for little gain on a catalogue that has 1–6 photos per product.

## 2. Storyboards

### Desktop (≥ 1024px wide and ≥ 720px tall)

```
┌ header (sticky, 66px) ───────────────────────────────────────────────┐
│ breadcrumb                                                           │
│ ┌ thumbs ┐┌ gallery 4:5 (existing, 3D) ┐   ┌ PURCHASE RAIL (sticky) ┐ │
│ │        ││  variant image first       │   │ h1 · ♡ · hanger        │ │
│ └────────┘└────────────────────────────┘   │ price · availability   │ │
│  ── 1 Lede: heading + body (text)          │ options                │ │
│  ── 2 Wide image 16:9 + caption            │ Add to bag · Personal. │ │
│  ── 3 Split: image 4:5 | heading + body    │ try-on                 │ │
│  ── 4 Variant section (selected variant)   └────────────────────────┘ │
│  ── 5 Generic styling + "finish may differ"                          │
│ ┌ Details & care band (full width) ────────────────────────────────┐ │
│ │ Description · Details · Shipping · Materials · Care (existing)   │ │
│ └──────────────────────────────────────────────────────────────────┘ │
│ Reviews (existing) · Related pieces (existing)                       │
└──────────────────────────────────────────────────────────────────────┘
```

Structure: gallery, purchase rail and story are three siblings of the product grid, in
that DOM order. On desktop, CSS grid places the story under the gallery and makes the
rail span both rows. On phones the same order reads gallery → purchase → story, so price
and Add to bag never sit behind the story, and the tab order is the same everywhere.
(An earlier prototype draft nested the story inside the gallery column. On phones that
pushed the purchase block below the whole story, which the screenshots caught.)

The rail stays pinned only while the story column is beside it, then scrolls away
normally. The accordions move from the rail to the band so the pinned rail stays short.
A tall rail on a short window would hide its own lower controls.

### Desktop on a short window (≥ 1024px wide, < 720px tall)

The rail scrolls normally, and the phone bar (below) provides Add to bag.

### Phone and tablet (< 1024px)

```
header · breadcrumb
gallery 4:5 + thumbnail strip below (existing)
h1 · ♡ · hanger / price · availability / options / Add to bag · Personalize / try-on
── 1 Lede (text)
── 2 Wide image (16:9), caption
── 3 Image (4:5) then text
── 4 Variant section / 5 Styling
Details & care band (accordions) · Reviews · Related
┌ bottom bar (fixed): price · variant · [Add to bag] ┐   ← only after the main buy row has scrolled up out of view
```

The phone layout is designed for one column: images come before their text, and every
section is ordinary content. The bottom bar is **part of the same form** as the main
Add to bag (see §4), so it is not a second purchase implementation.

## 3. Sections: order and purpose

| # | Section | Purpose | Required? |
| --- | --- | --- | --- |
| 0 | Gallery + purchase rail | Existing purchase experience; variant image first | Always (unchanged) |
| 1 | Lede (text) | Merchant's introduction to the piece | Optional |
| 2 | Wide image | Atmosphere and scale | Optional |
| 3 | Image + text | Close-up of a design detail with the merchant's words | Optional, repeatable |
| 4 | Variant-specific image + text | Shows the selected variant, only when assigned to it | Optional |
| 5 | Generic styling image + text | Styling context; labelled "finish may differ" on multi-finish products | Optional |
| — | Details & care band | Existing accordions, unchanged content | Always in editorial mode |
| — | Reviews, related pieces | Existing | Unchanged |

Production uses **three layouts** (`text`, `wide_image`, `image_text`). Sections 1–5 are
examples of merchant content in those layouts, not fixed slots. The prototype's eyebrow
labels ("The piece", "Detail", …) are fixture text. Production shows only what the
merchant wrote.

## 4. Purchase controls and existing features

| Control | Placement | Behaviour |
| --- | --- | --- |
| Price, availability | Rail (desktop), top block + bar (phone) | From the one `useOptimisticVariant` value; changes at the same moment as the gallery and story sections |
| Variant options | Rail / top block | Existing `ProductOptionPicker` (navigate with `replace` + `preventScrollReset`); the URL stays the single variant state |
| Add to bag | Rail / top block; phone bar | The bar button is a second **submit button inside the same `CartForm`**, rendered in the same `AddToBagGuard` callback. It submits the same lines, uses the same allergen warning and disabled state, and shows Sold out the same way |
| Personalize | Rail / top block only | Unchanged dialog; the bar does not offer it |
| Favourite, fitting room | Beside the title | Unchanged |
| Try-on | Rail / top block | Unchanged (per selected variant) |
| 3D viewer | Gallery | Unchanged; its fidelity is out of scope |
| Care, materials, details, description, shipping | Details & care band (editorial mode) / rail (no editorial) | Same components; only their place changes |
| Reviews, related | After the band | Unchanged |

Rules for the phone bar:

- Shown only once the main buy row has scrolled up past the header (`IntersectionObserver`),
  hidden again when it comes back. It never reads or changes the scroll position.
- Hidden while the product media gate is up. The skeleton is `z-40`, so the bar must not
  render above it.
- The page gets bottom padding while the bar shows. `scroll-padding-bottom` keeps focused
  controls and in-page jumps clear of the bar, and `scroll-padding-top` keeps them clear
  of the header.
- Dialogs (`Dialog` z-100, `Aside` z-70, ring-size helper z-50) sit above the bar (z-45).
- It has a 48px button and respects `env(safe-area-inset-bottom)`.

## 5. Motion, reduced motion and fallback

| State | Behaviour |
| --- | --- |
| Normal motion, supporting browser | Story images fade from 35% to full opacity as they enter (`view()` timeline). No scale, no drift, no JS. |
| Normal motion, browser without scroll-driven animations | Static (the `@supports` block is skipped) |
| `prefers-reduced-motion: reduce` | Static: the motion rules sit inside `@media (prefers-reduced-motion: no-preference)` and are also cancelled explicitly. The global rule in `tailwind.css` shortens animation **durations**, but that is not relied on to stop scroll-linked animations |
| No editorial content | Today's page, pixel-identical |
| Story image fails | That image, its caption and its variant note are removed. If the section has no text either, the whole section is removed. Purchase is unaffected |
| All editorial images fail | Text sections remain; gallery and purchase unchanged |
| Loading | Story images are `loading="lazy"` with `width`/`height` (no layout shift). The media gate keeps waiting only for the **primary gallery image**, as today; editorial assets never extend it |

Checked in the prototype (Playwright on the file, Chromium):

| Check | Result |
| --- | --- |
| Scroll-driven animations: normal / reduced motion | 4 / 0 |
| Desktop rail pinned after scrolling into the story | top at 90px (header + 24px) |
| Desktop bottom bar | not shown at 1280×800; shown at 1280×640 |
| Tab from page top reaches Add to bag | yes |
| Variant B: variant-A section | hidden |
| Variant C: Add to bag | disabled ("Sold out"), URL `?variant=c` |
| `fail=1`: wide section / missing-image section text | removed / text still shown |
| Phone bar Add to bag | submits the same form |
| Phone: main Add to bag above the story | yes |
| Horizontal overflow at 360 / 390px | 0 / 0 |

## 6. Keyboard, touch and native navigation

- **No scroll hijacking.** There are no wheel, touch or scroll listeners, no
  `scroll-snap`, no pinning beyond the existing sticky rail, and no animation gates.
- **Focus never moves on scroll.** Story sections contain no focusable elements, so the
  tab order stays: breadcrumb → gallery thumbnails → title actions → options → Add to bag →
  Personalize → try-on → band accordions → reviews.
- **Native back/forward.** Variant changes still use `replace`, so Back leaves the product
  as today. The browser restores the scroll position on Back. No scroll position is stored
  or restored by our code.
- **Touch.** Touch targets are ≥ 44px. The prototype's option buttons are 44px tall;
  today's production option buttons (`min-h-10` = 35px) and swatches (`h-8` = 28px) are
  smaller. That is a pre-existing US-048 item, listed below as a decision.
- **Semantics.** The story is a labelled region. Text sections are `section`s with an
  `h2`; image sections are `figure`s with an optional `figcaption`. Merchant alt text is
  required for an image to render (see §7).

## 7. Proposed Shopify content model (not created)

Existing definitions on `xujg7b-as.myshopify.com` (read-only Admin inventory, 2026-12-10)
include no editorial or story model. The closest pattern is the US-077 care profile
(a merchant-owned metaobject referenced by a product metafield), which this follows.

**Metaobject definition `jeweliette_product_story_section`** ("Product story section"),
merchant-owned. Storefront access `PUBLIC_READ`. Capabilities: **Translatable** on,
**Publishable** on (draft/active is the per-section on/off switch). No online-store
capability (it is not a page builder).

| Key | Type | Rule |
| --- | --- | --- |
| `title` | Single line text, required | Admin label only, never shown |
| `layout` | Single line text, choices `text`, `wide_image`, `image_text` | Unknown value → section dropped |
| `heading` | Single line text | Optional; at most 90 characters |
| `body` | Multi-line text | Optional, plain text (no HTML); each line is a paragraph; at most 700 characters |
| `image` | File (images only) | Required for `wide_image` and `image_text` |
| `image_alt` | Single line text | Required whenever `image` is set; translatable |
| `caption` | Single line text | Optional |
| `variants` | List of product variants | Optional. Empty means a generic section |

**Product metafield `jeweliette.story_sections`**: list of metaobject references limited
to that type, at most 8 entries, `PUBLIC_READ`, pinned on the product page in the admin.

- **Assignment and order:** the list order is the display order. The merchant reorders
  sections by dragging them in the product's metafield. One section may be reused by
  several products (for example a brand styling section).
- **Disable:** set a section to *Draft* (hidden everywhere) or remove it from one
  product's list. *To verify before implementation:* that the Storefront API omits draft
  entries of a publishable type. Until that is verified, the loader also skips any entry
  it cannot read.
- **Translation and fallback:** translate in Translate & Adapt (Metaobjects). The
  Storefront API returns the primary language (English, the store's only published
  language today) for untranslated fields, so a section may mix languages field by
  field, as care profiles can. Alt text lives in the section rather than on the file,
  so it is translated with the section.
- **Variant resolution:** a section with `variants` shows only while one of those
  variants is selected. A selected variant with no section of its own shows only the
  generic sections. Nothing is substituted from another variant, and nothing is matched
  by file name or option text (option values are translated, variant GIDs are not).
  Generic image sections on a product with more than one colour/finish value show
  "Styling image. The finish shown may differ from your selection."
- **Validation (loader, server):** sections with an unknown layout, image layouts
  without an image or alt text, and text sections without a heading or body are dropped.
  Over-long fields are cut at a word boundary. Problems are logged as codes only.
- **Without editorial content:** a missing metafield, an empty list, every section
  dropped, or a failed lookup all give today's page unchanged.
- **Scopes:** reading needs Storefront `unauthenticated_read_metaobjects` (already
  required by care profiles). Creating the definitions and assignments later needs Admin
  `write_metaobject_definitions`, `write_metaobjects` and `write_products`. The care
  content app has exactly these, but it is a different purpose, so this is a decision
  below. Uploading images needs `write_files`, or the merchant uploads them by hand.
  No permission changes are proposed in this phase.

## 8. Proposed budgets (for approval)

Baseline: today's product page, measured on 2026-12-10 with local `npm run preview`
(MiniOxygen) against `xujg7b-as.myshopify.com`. It was **not** measured on Oxygen
staging. See [Baseline](#baseline-measurements) for numbers and method.

| # | Metric and threshold | Conditions | Tool | Verification |
| --- | --- | --- | --- | --- |
| P1 | LCP on a product **with** editorial content ≤ baseline median + 100 ms | Phone 412×823, 4× CPU, 150 ms RTT / 1.6 Mbps, cold cache; desktop 1350×940 unthrottled | Playwright + PerformanceObserver (script in §Baseline), 3 runs, median | Local preview before merge; Oxygen staging after deploy |
| P2 | Media gate release ≤ baseline + 100 ms (editorial assets never delay it) | Same | Same (time to visible `h1`) | Same |
| P3 | CLS ≤ 0.02 over a full-page scroll | Same | Same | Same |
| P4 | Added route JS ≤ 3 KB gzip over today's `products._handle` chunk (11.7 KB gz); 0 KB for motion; no new dependency | Production build | gzip size of `dist/client/assets/products._handle-*.js` | Before merge |
| P5 | No editorial image requested before it nears the viewport; each editorial image ≤ 200 KB at phone width (Shopify CDN `width`) | Phone profile, load without scrolling, then full scroll | CDP network log | E2E (fixture path) and staging |
| P6 | Scroll responsiveness: frames > 50 ms during a scripted full-page scroll ≤ baseline + 2; long-task blocking (TBT proxy) ≤ baseline + 50 ms | Phone profile, 4× CPU | rAF frame gaps + Long Tasks API | Local and staging |
| P7 | Variant change: price, availability, gallery image and story sections update together, ≤ 200 ms interaction latency | Desktop and phone | Playwright Event Timing | E2E |
| A1 | Every purchase control reachable by Tab in DOM order; no focus move on scroll | Desktop, phone | Playwright | E2E |
| A2 | No focused element is covered by the sticky header or phone bar | Phone 390×844, desktop 1280×640 | Playwright: for each tab stop, intersect its rectangle with header and bar rectangles | E2E |
| A3 | Reduced motion: `document.getAnimations()` = 0 in the story | `reducedMotion: 'reduce'` | Playwright | E2E |
| A4 | No horizontal overflow at 320/360/390px and at 200% zoom (1280px at 200%) | — | Playwright | E2E |
| A5 | Automated rule scan, 0 serious/critical | — | **No tool installed** (no axe/Lighthouse in the repo). Options: approve `@axe-core/playwright` (dev dependency), or use the Chrome DevTools Lighthouse panel by hand | Decision below |
| A6 | Manual: VoiceOver iOS and NVDA/Chrome read the story in order with alt text; the bar is announced once; contrast of new text ≥ 4.5:1 (primary `#735e5d` on cream `#f3ecea` ≈ 5.1:1, calculated) | Real devices | Manual | Staging, recorded in docs |

### Baseline measurements

Median of 3 cold-cache runs per profile, 2026-12-10.

| Product | Profile | LCP ms | Gate release (h1 visible) ms | CLS (full scroll) | Long-task blocking ms | Frames > 50 ms while scrolling | JS KB | Image KB | Total KB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| teardrop-pave-necklace (6 images, 2 variants) | Phone | 3948 | 8107 | 0.000 | 657 | 2 / 67 | 213 | 359 | 682 |
| teardrop-pave-necklace | Desktop | 444 | 2747 | 0.002 | 0 | 0 / 31 | 213 | 223 | 546 |
| customizable-round-signet-ring (2 images, 3D, customization) | Phone | 3884 | 6452 | 0.000 | 412 | 2 / 70 | 213 | 225 | 550 |
| customizable-round-signet-ring | Desktop | 492 | 2499 | 0.000 | 0 | 0 / 30 | 214 | 170 | 497 |

KB are transferred (compressed) bytes. Spread between runs is large (phone LCP 1996–4268 ms, phone gate 5410–8648 ms, first desktop run ~2.4 s LCP on a cold server), so budgets P1, P2 and P6 compare medians of at least 3 runs taken in the same session. LCP is reported by Chromium while the page is still covered by the media-gate skeleton, so **gate release** is the better measure of when the shopper can see and use the page. Production route chunk `products._handle`: 38.7 KB raw / 11.7 KB gzip; all client JS in the build: 85 files, 2123 KB raw / 614 KB gzip.

Method and limitations: a local Playwright script (`baseline.mjs`, kept outside the repository; to be added as the opt-in staging spec in the next phase) (Playwright Chromium, CDP
network and CPU throttling, PerformanceObserver for LCP/CLS/long tasks, rAF gaps while
scrolling one third of a viewport every 120 ms). Local MiniOxygen is not Oxygen's edge, and
the store's CDN images are real. The numbers are a relative baseline for the budgets, not
field data. INP and Lighthouse scores were not measured.

## 9. Implementation and regression-test plan (next phase, after approval)

**Likely files**

| File | Change |
| --- | --- |
| `app/lib/product-story.ts` (new) | `PRODUCT_STORY_FRAGMENT`; `parseProductStory()` (validation, codes); `visibleStorySections(sections, variantId)`; `needsFinishNote(options)` |
| `app/routes/products.$handle.tsx` | Fragment in `PRODUCT_FRAGMENT`; parse in the loader; editorial/fallback layout switch |
| `app/components/product/ProductStory.tsx` (new) | Story region; sections; per-image failure |
| `app/components/product/ProductDetailsAccordions.tsx` (new, extracted) | Today's accordions moved out of the route unchanged, so both placements use one component |
| `app/components/product/ProductForm.tsx` | Optional phone bar as a second submit button inside the existing `CartForm` and `AddToBagGuard` callback |
| `app/components/product/product-page-layout.ts` | Grid placement of gallery / rail / story; rail sticky condition (width and height) |
| `app/styles/tailwind.css` | Story reveal keyframes inside `@supports` + `no-preference`; `scroll-padding` |
| `app/lib/messages/{en,pt,fr}.ts` | `product.story.label`, `product.story.finishMayDiffer`, `product.detailsAndCare`, `product.bar.label`, availability keys if approved |
| `*.generated.d.ts` | `npm run codegen` |
| `docs/product-story.md` (new), `architecture.md`, `i18n.md`, `responsive.md`, `testing.md`, `CLAUDE.md` | Model, setup, flow, tests, staging results |

**Tests**

| Area | Test |
| --- | --- |
| Content present/absent | Unit: parse valid, empty, missing metafield, unknown layout, image without alt, over-long text, failed lookup → fallback. Component: route renders today's layout without content and the story + band with content |
| Asset failure | Component: `error` on one image removes that figure; a section with no text disappears; Add to bag stays enabled. E2E: route Shopify CDN image requests for story images to 404 (`page.route`) |
| Variant consistency | Unit: `visibleStorySections` by variant id. Component: switching the variant updates price, availability, gallery image and sections in one render. E2E: a swatch click updates them together and the URL |
| Sold out | Component and E2E: main and bar buttons both disabled with "Sold out" |
| Add to bag before animation | E2E: click Add to bag immediately after the gate lifts, and from the phone bar mid-story; the cart drawer opens and the line is added |
| Reduced motion / static | E2E with `reducedMotion: 'reduce'`: no story animations, same content |
| Phone, keyboard, native nav | E2E at 390×844: bar visibility, no overlap of focused elements (A2), tab order (A1), Back after a variant change leaves the product, no horizontal overflow |
| Existing features | Existing suites must pass unchanged (`customization`, `favorites`, `fitting-room`, `try-on`, `3d-viewer`, `care`, `product-reviews`, `swatch`, `product-media`), plus each run in editorial mode in component tests |
| Translation | Component: PT/FR UI strings; English Shopify fields under a PT locale render without error (as `translation-fallback.test.ts`); `messages.test.ts` keys |
| Determinism without store content | CI uses `mock.shop`, which has no editorial content. Fixture-backed coverage comes from component/integration tests that render the real route with a mocked storefront response containing sections. The E2E suite covers the fallback path in CI. An opt-in `tests/staging/product-story.staging.spec.ts` covers the editorial path, budgets P1–P6 and A1–A4 on the real store and staging URL. None of these may be skipped silently; the staging spec fails loudly when its product has no sections |
| Staging | Run the staging spec and the manual A6 checks on Oxygen staging; record results and the store/URL in `docs/product-story.md` |

## 10. Decisions (approved 2026-12-10)

1. Direction: "Atelier column" approved.
2. Accordions: in the story layout they move to the full-width Details & care band.
   Without story sections the page stays exactly as before.
3. Phone bar: shown only after the main Add to bag button has left the viewport (scrolled
   up past the header), and it must never hide focus indicators, warnings or controls.
4. A visible, translated "In stock / Sold out" line under the price.
5. "Styling image. The finish shown may differ from your selection." approved, in EN, PT
   and FR.
6. Images fade in only; no scroll-linked drift.
7. Content model approved with its length limits; reusable, not a page builder.
8. The model is created by a dry-run-first `story:sync` script with a new app and new
   credentials (`STORY_CONTENT_CLIENT_ID`/`STORY_CONTENT_CLIENT_SECRET`); no Shopify
   write until the dry-run output is approved.
9. Budgets P1–P7 and A1–A6 approved; `@axe-core/playwright` added as a dev dependency,
   limited to WCAG A and AA rules; manual keyboard, focus, touch, reduced-motion and
   sticky-content checks stay.
10. Touch targets: fix only controls this story changes or that fail the WCAG 2.2 minimum
    of 24 CSS px; broader work stays with US-048.
11. Staging: a product with several images (the one with the 3D model if possible), with
    editorial sections and images supplied by the product owner. Missing assets or alt
    text are reported, never invented.

## Pre-existing observations (not changed)

- `ProductMediaGate` locks scrolling and makes the page inert until the primary image
  decodes. The timeout fallback is 8 s after hydration; on the throttled phone profile the gate released after 5.4–8.6 s (see Baseline). One earlier attempt, the first request to a freshly started preview server, did not release it within 30 s; this did not happen again. US-079 must not lengthen it, and the
  gate itself is outside this story unless you decide otherwise.
- The product description is injected with `dangerouslySetInnerHTML`. Story text is plain
  text and does not add to this.
- All 27 product images in the store have no alt text (the gallery falls back to the
  title).
- 9 of 10 products have 1–6 images and one has a 3D model. Most products would need new
  merchant imagery for a meaningful story.
