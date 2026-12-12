# Responsive design

Every page must work on a phone (story **US-048**, assigned to another team member). This
page holds the shared rules and the audit table that US-048 fills in. The only responsive
change made so far is the header mode switch below, done in **US-046** because the language
selector needed it; it is not the US-048 audit and does not complete US-048.

## Breakpoints

Tailwind 4 defaults plus two custom breakpoints from the `@theme` block in
`app/styles/tailwind.css`. Breakpoints are `min-width` media queries. Media queries resolve
`rem` against the browser default (16px), not the 14px root font size.

| Prefix | Defined as | Width | Use in this codebase |
| --- | --- | --- | --- |
| *(none)* | — | 0+ | Mobile-first base styles |
| `xs` | `27rem` (custom) | 432px | Defined but currently unused |
| `sm` | `40rem` | 640px | Small tablets / landscape phones |
| `md` | `48rem` | 768px | Tablets |
| `tablet` | `50rem` (custom) | 800px | Page layouts (home hero, section padding) |
| `lg` | `64rem` | 1024px | Desktop grids |
| `xl` | `80rem` | 1280px | Wide desktop; **site header switches from compact (menu button) to desktop navigation**; product grids add columns |

The root font size is 87.5% (14px), and 93.75% at 1700px and up (`app/styles/tailwind.css`).
`rem`-based sizes (`text-base`, `p-4`, `min-h-11`) are therefore 12.5% smaller than
Tailwind's documented pixel values. For example, `min-h-11` is 38.5px, not 44px. This
affects touch targets and input font sizes. It is tracked for US-048 and was not changed
by US-046 or US-047.

## Site header modes

The header in `components/layout/Header.tsx` has two modes, switched at `xl` (1280px).
Only the header uses this switch; the page layouts keep using `tablet`. This scoped change
belongs to **US-046** (language selector integration).

| Width | Header |
| --- | --- |
| < 1280px | Compact: menu button, logo, search, favorites, fitting room, bag. The menu holds the navigation, "My account", "Shopping bag" and the language selector. |
| ≥ 1280px | Desktop: logo, centred navigation, language selector, search, favorites, fitting room, account, bag. |

Why 1280px (US-046): the language selector (2 × 44px) made the desktop header too wide
below that. Measured in Chromium with fonts loaded, on the current store menu, in EN and PT (two options):

| Width | Gap between last nav link and first action |
| --- | --- |
| 800px (old switch point) | Overlap of 41px; header content 855px wide |
| 1024px | 0px |
| 1100px | 17px |
| 1180px | 55px |
| 1280px | 74px |

**Re-check with French (three always-visible buttons, 3 × 44px; replaced by the dropdown
below)**, same method, in EN, PT and FR:

| Width | Gap between last nav link and first action | Selector buttons |
| --- | --- | --- |
| 1279px | compact header (desktop nav hidden) | in the menu |
| 1280px | 30px | 44×44 each |
| 1366px | 70px | 44×44 each |
| 1440px | 105px | 44×44 each |
| Menu at 360px / 375px | no horizontal overflow | 3 × 44×44 in one row |

The third option fits at 1280px without any layout change, so the switch point stays at
`xl`. Each further language would cost another 44px: re-measure before adding one.

**Re-check with the language dropdown** (one 76–78×44px trigger instead of three
buttons), same method, in EN, PT and FR:

| Width | Header mode | Gap between last nav link and the trigger |
| --- | --- | --- |
| 1279px | compact (current) | — |
| 1280px | desktop (current) | 84–86px |
| 1366px | desktop (current) | 124–126px |
| 1024px | desktop, *temporary experiment* | 0px (links touch the trigger) |
| 1100px | desktop, *temporary experiment* | 27–29px |
| 1180px | desktop, *temporary experiment* | 65–67px |
| 1240px | desktop, *temporary experiment* | 93–95px |

The experiment rows were measured with the header switch moved to `lg` in the working tree
only, then reverted. `lg` (1024px) still has no room. A header-specific breakpoint around
1100px would leave about 28px, which would need a new token, since Tailwind has no
breakpoint there. The switch point stays at `xl` (1280px) until that is decided.

The header used to switch at `tablet` (800px). Tablets and small laptops (800–1279px) now
get the compact header. `tests/e2e/header.spec.ts` checks both modes just below and at
1280px in EN, PT and FR: visibility, no horizontal overflow (also with the panel open), a
44px trigger and three 44px options, and a nav-to-trigger gap of at least 16px. A longer
Shopify menu needs a re-check.

## Rules

- **Mobile-first**: write base classes for phones and add `sm:`/`tablet:`/`lg:` upwards.
  Use the existing breakpoints; do not add a second layout system.
- **Fix it in the shared component** (header, `Aside`, cart, `ProductItem`,
  `CatalogFilters`, `PaginatedResourceSection`) rather than patching each page.
- **Touch targets** must be at least 44×44 CSS px, including icon buttons, swatches,
  quantity steppers and close buttons. Check the computed size given the 14px root.
  New controls can use explicit pixels (`min-h-[44px] min-w-[44px]`), as `LanguageSelector` does.
- **No hover-only interactions**: anything revealed or triggered on `:hover` needs a touch
  and keyboard path. Give clear `:active` and `:focus-visible` states.
- **Inputs at 16px or more**: iOS Safari zooms the page when an input below 16px is focused.
- **No horizontal overflow** at 360px. Wide content (tables, galleries, filter bars) scrolls
  inside its own container (`overflow-x-auto`); the page does not scroll sideways. Examples
  already in the code: the order table in `account.orders.$id.tsx` and tables in `RichText`.
- **Fixed and sticky elements** (the sticky header, asides/drawers, dialogs) must not cover
  content or actions. Use `dvh`/`svh` units for full-height panels.
  The shared `Dialog` centres its panel with `m-auto` in a scrolling flex overlay, so a
  panel taller than a short screen starts at the top and scrolls instead of being cut off.
- **Dropdowns and popovers** (filters, sort) stay within the viewport.
- **Longer text**: Portuguese and French strings are usually longer than English. Layouts
  must wrap rather than truncate or overflow, so check in every supported language (EN, PT,
  FR).

## Product page (US-079)

- **Layout**: below `lg` (1024px) the gallery is a horizontal strip (native proximity
  scroll-snap, the next image peeking, a position line) above the purchase panel. From `lg`
  the image area takes the remaining width beside a 340px panel (400px from `xl`).
- **Sticky panel**: from `lg` the purchase panel is sticky under the 66px header and scrolls
  inside itself when taller than the viewport (`max-height` minus the compact bar while it
  shows), so every control stays reachable; it never traps the page scroll.
- **Compact bar**: fixed to the bottom on every width once Add to bag has scrolled out above.
  While it shows it reserves its height (`body` padding, `scroll-padding-bottom`, `--pdp-bar-h`),
  and `html:has([data-product-page])` sets `scroll-padding-top` for the header, so a focused
  element is never under either (checked in `product-page.spec.ts`, waiting for smooth
  scrolling to settle).
- **Targets**: every control the redesign touches is at least 44×44 CSS px in computed
  pixels (sizes, materials, colour swatch labels, secondary actions, zoom and rail buttons,
  disclosures); product card swatches are 24px targets around a 16px dot (WCAG 2.5.8).
- **Touch**: a tap on an image opens the zoom view; the page's own pinch-zoom is never
  intercepted. Hover zoom only runs for a fine pointer.

## How to test on mobile

1. **Browser devtools**: device toolbar at 360, 375, 390 and 768px wide, plus 1280px to catch
   desktop regressions. Enable touch simulation.
2. **Real device on the local network**: `npm run dev -- --host` exposes the dev server.
   That flag is passed through to the Shopify CLI and was not tested (**unverified**).
   Customer-account flows need the public-domain setup described in the README. The camera
   try-on needs a secure context (HTTPS): over plain-HTTP LAN it shows the fallback, so
   test the camera through the public HTTPS domain setup or a deployment.
3. **Playwright**: there is no mobile project yet. `tests/e2e/footer.spec.ts` shows the
   per-test pattern (`page.setViewportSize({width: 375, height: 812})`), used by
   `header.spec.ts` and `language.spec.ts` (US-046) and `language-layout.spec.ts` (US-047:
   no sideways scroll or overflowing controls in PT and FR on the main pages and the menu
   drawer). `fitting-room.spec.ts` and `try-on.spec.ts` use a `test.describe('phone')` block
   with `test.use({userAgent, viewport, hasTouch})`. Mobile checks for the other critical
   flows (cart, account, checkout hand-off) are part of US-048.
4. **Checks per page**: no horizontal scrollbar; header, menu, search, cart drawer and footer
   usable; every button reachable by touch and keyboard; forms usable with the on-screen keyboard.

## Audit (US-048)

Owned by US-048 (another team member); not started by US-046/US-047. Scope: every route and the shared layout at 360/375/390/768/1280px, in
EN, PT and FR.

| Page / component | Width(s) | Issue found | Fix |
| --- | --- | --- | --- |
| — | — | — | — |

Known items before the audit (see [architecture.md → Known issues](architecture.md#known-issues)):
- Inputs styled `text-base` render at 14px because of the root font size; the engraving
  input (`EngravingEditor.tsx`, in the Personalize dialog) uses `text-sm` (about 12.25px).
- Header favorites and fitting-room links are `h-10 w-10` (40px nominal, 35px computed).
- `size-11`/`min-h-11`, used throughout as the "44px" target, compute to 38.5px.
