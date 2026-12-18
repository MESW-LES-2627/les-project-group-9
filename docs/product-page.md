# Product page (US-079)

The product page (`app/routes/products.$handle.tsx`) presents a piece through a large,
scroll-following image layout beside a sticky purchase panel. This page records the approved
design, the data rules, the accessibility and motion rules, the budgets with their
measurements, the manual checks and the known limitations. Structure and "where do I change
X" are in [architecture.md](architecture.md#product-page-us-079).

## Design

| Area | What the shopper gets | Code |
| --- | --- | --- |
| Gallery, desktop (lg+) | The first image spans the image area; the rest go in pairs; an odd last image spans its row, so no cell is ever empty. Row proportions come from the images (full rows 0.85 to 1.25 width/height, pairs share the mean of their two ratios within 0.75 to 1), so close-ups are barely cropped. The image area takes all the width the 340px (lg) / 400px (xl) panel leaves, with 6px gutters. | `ProductMediaGallery.tsx`, `lib/product-page/media.ts` |
| Rail | A sticky column of 44px thumbnails beside the images: it marks the image crossing the viewport's centre line (`aria-current`), fills a thin progress line, and scrolls to an image when clicked. Thumbnails are 88px centre crops, lazy and low priority. | `ProductMediaGallery.tsx` |
| Gallery, phone and tablet | A horizontal strip (native proximity scroll-snap, CSS only), the next image peeking, a "2 / 5" position line. A new variant brings the strip back to its first image. | `ProductMediaGallery.tsx` |
| Zoom | Fine pointer: hovering magnifies the image inside its frame (2.2x) and pans with the pointer, from a 2000px rendition fetched on the first hover. It returns to the plain image when the pointer leaves, and also when a leave is missed: a pointer move elsewhere on the page, the mouse leaving the window, the window losing focus or the tab being hidden. Everyone: a visible 44px zoom button on each image, or a click/tap on the image, opens the zoom view (shared `Dialog`). | `ProductMediaGallery.tsx`, `ProductZoomViewer.tsx`, `lib/product-page/zoom.ts` |
| 3D model | Its own tile, second in the sequence, with a sized poster and Rotate in 3D; the viewer loads on demand and a loading status shows while it downloads without blocking the page (US-015). The wheel always scrolls the page, while touch drag rotates the model and pinch zooms it (US-014). The model material follows the selected metal tone; an unsupported colour keeps the default look and shows a message (US-012). The GLB must be modelled in the metal of the colour option's **first** value: that value keeps the model's own material and every other metal replaces it with a flat tone (`modelColorsFor()`). A model that fails to load disappears with its rail entry. | `ProductMediaGallery.tsx`, `Product3dViewer.tsx` (`disableWheelZoom`), `lib/model3d-color.ts` |
| Purchase panel | Sticky under the header on desktop, scrolling inside itself when taller than the viewport. Category, title, material descriptor, price with the rating summary (only when there are ratings), availability, the options, Add to bag with the favourite beside it, then the secondary actions and the information sections. | `products.$handle.tsx`, `ProductForm.tsx` |
| Options | Native radio groups: material miniatures with the label always visible, genuine colour swatches, one scrolling row of sizes (edge fades, back/forward buttons only on overflow, selected size kept in view inside the row), other options as pills. | `ProductOptionSelector.tsx`, `lib/product-page/option-kind.ts`, `material-thumb.ts` |
| Actions | Add to bag is the one primary action. Personalize, Try on and Add to fitting room are outlined 48px secondary buttons with a line icon: one is full width, two share a row, three put Personalize on its own row. | `ProductForm.tsx`, `FittingRoomButton.tsx` (`variant="action"`), `TryOnButton.tsx` |
| Information | Details (key facts), Materials, Care instructions (US-077 rules) and Shipping as disclosures with a bold heading and one line icon. "About this piece" below the gallery shows the description with its first paragraph as a lead. | `ProductInfoPanel.tsx`, `ProductDisclosure.tsx`, `CareInstructions.tsx`, `ProductAbout.tsx` |
| Compact bar | Fixed to the bottom once Add to bag has scrolled out above: title, variant, price, availability and Add to bag; on desktop also compact material/colour selectors. | `CompactPurchaseBar.tsx` |
| Loading | The existing gate keeps the page behind a skeleton (now matching this layout) until the lead image has decoded, or 8 s. The 3D viewer is outside the gate: its script and model load on demand, with a loading status inside the 3D tile. | `ProductMediaGate.tsx`, `ProductPageSkeleton.tsx`, `Product3dViewer.tsx` |
| Product card marker | A card shows a small "3D" badge beside the product badge when the product has a `Model3d` in its media (US-016). No Shopify metafield is needed; products without a model show nothing. | `ProductItem.tsx`, `lib/model3d.ts` (`has3dModel`) |

## Data rules

Everything comes from data the page already loaded; nothing is invented and nothing is
written to Shopify.

- **Image order**: all product images, the selected variant's image first, never repeated;
  the 3D model is second. A variant image that is not among the product images still leads.
- **Description**: parsed and sanitized in the loader with the allow list in
  `lib/safe-html.ts`; the page renders the nodes with `SafeNodes`. The page never renders
  Shopify HTML as markup and does not ship the parser (about 3 KB gzip saved).
- **Key facts**: type (the Shopify category name when the product type is empty), metal,
  gemstone, gem colour; empty and sentinel metafields are left out. Materials are those of the
  selected colour.
- **Rating summary**: only when the product has at least one verified rating (US-060 data).
- **Reviews**: sorted, filtered and paged on the server from the URL (US-061, see
  [architecture.md](architecture.md#sort-and-filter-reviews-us-061)).
- **Availability**: "In stock" or "Sold out" from the selected variant; no stock counts.
- **Shipping**: the existing sentence only. No delivery, return or guarantee claims.

### Option detection

`optionKind(name, values)` in `lib/product-page/option-kind.ts`:

1. A size word in the name (`isSizeOption`, EN/PT/FR) → **size** row.
2. The name says material, metal, finish or plating (EN/PT/FR) → **material**.
3. A colour or finish word (`isColorOption`) **and every value is a known metal** (gold,
   silver, rose gold, platinum, in EN/PT/FR) → **material**, legend "Material".
4. A colour word with any other value → **colour** swatches (Crystal: Blue/Clear/Pink;
   a watch's Band color: Burgundy).
5. Anything else → text pills.

One unknown value keeps a colour option a colour selector, so a value is never shown as a
metal it is not. Option names and values are only read.

### Material thumbnails

`materialThumb()` in `lib/product-page/material-thumb.ts`, for each material value:

1. The Shopify swatch image of the value.
2. Otherwise a variant image, trying in order: the variant with this value and the other
   current selections; the first selectable variant (available first); any loaded variant
   with this value. **An image that a variant of another value also uses is skipped while a
   candidate with its own image exists**; if every candidate is shared, the order above wins.
3. Otherwise a metal-tone dot (the Shopify swatch colour, else the known tone), with the
   label.

The thumbnail is a centred square crop requested from the Shopify CDN at twice its CSS size
(112px for the 56px tile, 64px in the compact bar), lazy and low priority; it is decorative
(empty alt) and the label always names the value. Only variants the page already loaded are
used (selected, adjacent and first selectable variants).

Store state on 2026-12-11 (read-only check): the teardrop necklace's Silver and Gold, and the
single Gold value of the turtle charm, aura bracelet and butterfly earrings, get their
variant images; the ring's Silver gets its only silver photo through the rule above (see
[Known limitations](#known-limitations)); no product falls back to the dot.

### Sold-out semantics

Unchanged from `ProductOptionPicker`: a value that exists but is sold out stays selectable
(the page shows that variant; Add to bag reads "Sold out" and is disabled, and so is the
Personalize dialog's add button). Only a combination that exists in no variant is disabled.
Sold-out values are muted and struck through, and named "{value} (sold out)"
(`product.optionSoldOut`).

## Interaction and accessibility

- **One variant state**: picking a value navigates in place (`?Color=Silver`, `replace`, no
  scroll reset), as before, and keeps the review list parameters (US-061); the Personalize dialog and the compact bar use the same state.
- **One Add to bag**: `ProductForm` with `AddToBagGuard` (allergen confirmation, disabled while
  the profile loads). The compact bar's button clicks that button; it mirrors its label and
  disabled state ("Add to bag", "Adding…", "Sold out").
- **Radio groups**: one tab stop per group, arrow keys move and select (each move navigates in
  place), the legend shows the selected value.
- **Zoom view**: opened by the zoom button (keyboard and screen readers) or by clicking or
  tapping the image; focus trap, Escape and focus return come from `Dialog`. In the view:
  + / = and - zoom, 0 resets, Left/Right change image while it fits, the arrow keys pan a
  zoomed image, pinch zooms inside the view; buttons do the same. The page's own pinch-zoom
  is never intercepted.
- **Hover zoom** (WCAG 1.4.13): it appears only while hovering, stays while the pointer is
  over the image, and Escape dismisses it without moving the pointer.
- **Focus and sticky content**: `html:has([data-product-page])` sets `scroll-padding-top`
  for the header; the compact bar, while shown, reserves its height (`body` padding,
  `scroll-padding-bottom`, `--pdp-bar-h` for the panel's max height) and is inert while
  hidden. A focused element is never under either.
- **Targets**: every control the redesign touches is at least 44x44 CSS px computed.
- **No scroll hijacking**: native scrolling everywhere; no pinning, no smooth-scroll library,
  no snapping on the page (only proximity snap inside the phone image strip).

### Motion

- Each gallery image drifts gently inside its frame (translate -3% to 3%, scale 1.07) on a CSS
  view timeline (`.pdp-frame` / `.pdp-parallax` in `tailwind.css`): desktop widths only,
  never with `prefers-reduced-motion: reduce`, and still in browsers without view timelines
  (Firefox).
- The rail progress, the bar's slide and the disclosure chevrons use short transitions that
  `motion-reduce` turns off. Nothing waits for an animation: Add to bag, the bar and every
  control work at once.
- No animation library: GSAP and Lenis were evaluated in the design review and not adopted.

## Budgets and measurements

Lab measurements against the page on `origin/main` (`ddafee1`) in the same session: both
production builds served locally by `npm run preview` against the same store, Playwright
Chromium, cold cache, 5 runs per product and profile, medians.

- **Phone profile**: 412x823, DPR 2.625, 150 ms RTT, 1.6 Mbps down, CPU slowed 4x.
- **Desktop profile**: 1440x900, 40 ms RTT, 10 Mbps, no CPU slowdown.
- **Products**: turtle-hoop-charm (1 image), teardrop-pave-necklace (6 images, material
  option), customizable-round-signet-ring (2 images, 3D model, 42 variants).

Measured on 2026-12-11 (medians of 5; "current" is the `origin/main` page measured in the same
session):

| Budget | Phone result (current → redesigned) | Desktop result | Status |
| --- | --- | --- | --- |
| LCP: phone no more than 10% above the current page | 1 image 2.83 → 2.84 s (+0.4%); 6 images 2.85 → 2.83 s (−0.6%); ring 3.02 → 3.07 s (+1.6%) | — | Met |
| LCP: desktop 2.5 s or less | — | 0.40 → 0.44 s; 0.48 → 0.48 s; 1.08 → 0.58 s (first cold runs 2.38, 2.52 and 2.47 s; current 2.25, 2.36, 14.4 s) | Met on the median; the cold first run of the 6-image page was 2.52 s |
| CLS 0.02 or less | 0 / 0 / 0 (current 0 / 0 / 0) | 0 / 0 / 0 (current 0 / 0.002 / 0.008) | Met |
| TBT: phone no more than 100 ms above the current page | 25 → 25 ms; 0 → 26 ms; ring 134 → 54 ms | 0 ms | Met |
| JS before hydration: +5 KB target, +10 KB ceiling (gzip) | 179.0 → 188.1 KB (+9.1 KB) | same | Over the target, within the ceiling (see below) |
| JS after hydration: +0 KB | 36.4 → 36.4 KB | same | Met (the zoom view, about 1.4 KB, loads only when opened) |
| Image bytes up front: desktop 400 KB or less | — | 171 / 217 / 156 KB (current 166 / 224 / 165) | Met |
| Image bytes up front: phone no more than 60 KB above the current page | 216 → 181 KB; 276 → 286 KB (+10); 162 → 156 KB | — | Met |
| Requests (reported, not gated) | 52 → 53; 55 → 57; 50 → 52 | 52 → 56; 59 → 63; 53 → 56 | — |
| Scroll (1,000 px of the image section): dropped frames no more than the current page + 3, no long task over 200 ms in the median run | 0 → 2 dropped; longest task median 75 ms (single runs up to 131 ms; current 0) | 1 → 3 dropped; no long task | Met |
| Zoom: the large image is never requested before the first hover; no long task over 50 ms on the first hover | Not requested before hover; shown 50 to 82 ms after hover; no long task; Escape dismisses | — | Met |
| Accessibility | axe (WCAG 2.2 AA tags), full page, 390 and 1440 px: only the known footer contrast issue; the current page also fails card swatch target size and the ring's sold-out size contrast (17 nodes), both fixed. `product-page.spec.ts`: no serious or critical violation in the redesigned areas; no focused element under the header or the bar; every panel control at least 44px | | Met |

**JS before hydration, what was tried.** The description is parsed on the server and the
page ships only the renderer (`SafeNodes`, 1.1 KB, plus `ImagePlaceholder`, 0.5 KB) instead of
the parser (`SafeHtml` chunk, 2.6 KB): about 3 KB saved against rendering with `SafeHtml` in the
browser. The zoom view is loaded on first open (1.4 KB). No animation library is shipped (GSAP
and Lenis were evaluated and dropped). The remaining +9.1 KB is the new route code (product
route chunk 12.0 → 17.8 KB: gallery, option selectors, compact bar, sections), the
renderer (1.6 KB), the shared media rules (0.9 KB), the new strings (0.5 KB) and icons (0.2 KB).
Lazy-loading the compact bar would move about 1.5 KB to after hydration, which has a +0 budget,
so it was not done.

**Phone scroll long task.** In 3 of 5 phone runs a 75 to 131 ms task appears while the page
scrolls past Add to bag; it coincides with the compact bar appearing and reserving its height
(a page relayout under the 4x CPU slowdown). It is within the budget.

Baseline recorded in the US-079 design phase (2026-12-11, same tools; the store and the local
server were slower that day): phone LCP 3.76 / 3.99 / 4.84 s, desktop LCP 2.33 / 2.27 / 2.42 s,
phone TBT 621 / 490 / 1158 ms, CLS 0 / 0.002 / 0.008, JS 217 KB in total.

Staging: **pending** until the branch is deployed to the staging storefront; repeat the same
measurements there.

## Manual checks

Run these on staging (desktop Chrome, Safari, Firefox; an iPhone and an Android phone):

- **Keyboard**: Tab reaches the rail, every zoom button, each option group (one stop each;
  arrows move and change the variant, the URL updates without a jump), Add to bag, the
  secondary actions and each section; Enter/Space work; focus is always visible.
- **Zoom view**: open from a zoom button, zoom with + and -, pan with the arrows, change image
  with Left/Right, close with Escape; focus returns to the button.
- **Touch**: swipe the strip, tap an image to open the zoom view, pinch the page itself (the
  browser zooms normally), scroll the size row, open each section.
- **Reduced motion**: with the OS setting on, the images do not drift and the bar appears
  without sliding.
- **Compact bar with dialogs**: with the bar shown, open the allergen warning (a profile with a
  matching allergy), Personalize, the ring size help and the cart drawer; nothing is hidden by
  the bar, and the bar's Add to bag opens the same allergen warning.
- **Variants**: change material, colour and size; the lead image, price, availability,
  material descriptor, thumbnails and the bar follow; a sold-out size shows "Sold out" and a
  disabled Add to bag.
- **Image failure**: block one product image in the browser's developer tools; the layout
  closes up without a gap. Block the 3D model; its tile and rail entry disappear.
- **Screen readers** (VoiceOver, NVDA): the gallery region, rail entries "Show image n of m",
  zoom buttons, the Material/Colour/Size groups with the selected value, sold-out names, the
  compact bar region "Quick purchase".
- **200% zoom and 320px**: no horizontal page scroll; the size row and the image strip scroll
  inside themselves; the panel stays usable.
- **EN/PT/FR**: every label above in each language; longer PT/FR labels wrap, never overflow.

## Known limitations

- **Footer contrast**: the footer's copyright line fails WCAG contrast (axe, serious). It is
  outside this story and recorded as known issue 22 in architecture.md.
- **Ring Silver images**: 20 of the 21 Silver variants of the round signet ring carry the gold
  photo in Shopify. The thumbnail rule shows the silver photo, but selecting Silver / 5 still
  leads the gallery with the gold photo. The fix is to attach the silver image to those
  variants in the Shopify admin (owner action; nothing is written from code).
- **Firefox**: no view timelines, so no parallax; the images are still (accepted).
- **Rail and thumbnail requests**: the rail and material thumbnails are separate small CDN
  requests; they are budgeted by bytes, not by count.
