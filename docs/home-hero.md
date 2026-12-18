# Homepage hero (US-080)

The homepage hero (`app/routes/_index.tsx`) introduces the brand and the featured top-selling
pieces. It is server-rendered and fully usable before any enhancement loads, with subtle
native motion and no animation framework or scroll hijacking.

## Design

| Area | What the shopper gets | Code |
| --- | --- | --- |
| Copy panel | Brand eyebrow, headline, intro, the primary collection CTA and a secondary link to the featured pieces; on phones the copy and CTA come first, followed by the hero media. | `app/routes/_index.tsx` |
| Featured slideshow | The store's four best sellers with image, rank/category, title, price and a product link; arrow controls, progress segments and the "View piece" affordance. | `components/product/ProductSlideshow.tsx` |
| Manual controls | Previous/next arrows, direct slide selection, a visible pause/play button, mouse hover pause, focus pause, hidden-tab pause and horizontal touch swipe. | `ProductSlideshow.tsx` |
| Fallback hero | When there are no top sellers, the hero collection image/title card links to the collection; without copy images the layout uses the existing text fallbacks. | `app/routes/_index.tsx` |
| Motion | Copy rise-in on load, slide transition and image reveal using CSS transform/opacity only; desktop pointer parallax on the media written as CSS custom properties. Reduced motion turns animations and autoplay off. | `app/styles/tailwind.css`, `components/home/HeroEnhancer.tsx` |
| Resilience | Content and links are visible without JavaScript; `HeroEnhancer` catches listener failures and is skipped on coarse pointers or reduced motion; reduced motion hides the pause control because nothing auto-plays. | `HeroEnhancer.tsx`, `ProductSlideshow.tsx` |

## Content rules

- Hero, featured and story collections come from the Shopify `home-content` menu as before;
  top sellers are loaded with `products(first: 4, sortKey: BEST_SELLING)`. Menu item titles
  must not be translated (see [i18n.md](i18n.md)).
- Interface strings live in `app/lib/messages/{en,pt,fr}.ts` (including
  `home.pauseSlideshow`, `home.playSlideshow` and `home.viewPiece`); catalog content follows
  the active locale through the existing `@inContext` query.

## Story banner

The second homepage banner (`data-story`, the "One of one, just like you." block with
"Discover the collection") uses native scroll-driven motion: as it enters the viewport, the
image drifts inside its frame (`story-drift`) and the eyebrow, heading, description and CTA
rise in a short stagger (`story-rise`), with a small decorative sparkle (`story-spark`).
The CTA arrow also shifts diagonally on hover and keyboard focus.

- Only CSS `transform` (and the decorative sparkle's opacity) animates; the text never fades
  out, so contrast stays intact.
- Motion is gated by `@supports (animation-timeline: view())` and
  `prefers-reduced-motion: no-preference`; browsers without view timelines (e.g. Firefox),
  reduced-motion visitors and no-JS visitors get the same static, fully usable banner.
- Scroll-driven motion does not intercept scrolling and has no looping timer, so no pause
  control is needed. The image stays lazy and the content is present before it loads.
- The homepage wrapper uses `overflow-x-clip`, not `overflow-hidden`: an `overflow-hidden`
  ancestor becomes the nearest scroll container and freezes the banner's view timeline.
  Keep horizontal clipping on the individual framed sections if that wrapper changes.

## Landing browsing and product display

The landing page also focuses on browsing the pieces:

- **Featured showcase**: "Currently coveted" is an asymmetric editorial grid on desktop
  (the first product wider with a larger title, the others offset in a gentle stagger), a
  two-column grid on tablet, and a native horizontal snap rail on phones. It adapts to one,
  two, three or four products; the first product uses `ProductItem`'s `featured` treatment.
- **Product cards** (`components/product/ProductItem.tsx`): primary image gently zooms on
  hover and keyboard focus, the secondary image crossfades on hover/focus, quick-add buttons
  carry the card shadow, and the shared card is used across homepage, collections, Trending
  and recommendations.
- **Collections rail**: "Explore the collections" uses `components/shared/ScrollRail.tsx`:
  native horizontal scroll-snap with editorial 4:5 cards, index labels, hover/focus zoom and
  arrow cues, plus 44px previous/next buttons for keyboard/precision users. The rail also
  scrolls sideways while the mouse rests near its left or right edge (stopping when the mouse
  leaves, moves toward the centre, drags, wheels or the rail reaches that end; disabled under
  reduced motion), with a mouse wheel while it has room in that direction (at the ends the
  wheel scrolls the page normally), by click-dragging with the mouse (the click that ends a
  drag is blocked; keyboard and assistive-technology clicks, which have no press, never are,
  and every new press clears the block), by touch swipe and by trackpad horizontal gestures. The buttons scroll by
  about a viewport, disable at the ends and use instant scrolling under reduced motion.
- **Scroll cue**: the hero copy includes a small "Discover the edit" anchor to `#featured`;
  native smooth scrolling is used and reduced motion jumps instantly.
- **Landing motion**: section headings and desktop featured cards rise in with native view
  timelines (`landing-reveal`, `landing-card-reveal`); the marquee sparkles drift subtly.
  Only transform is animated on content; reduced motion and browsers without view timelines
  get the static layout. No new Shopify query is needed.

## Accessibility and motion rules

- The hero copy, collection links and active featured product are present in the first
  server response; no content depends on an animation finishing.
- Controls are real buttons with accessible names and at least 44×44 CSS px targets; the
  carousel exposes `aria-roledescription="carousel"`, a group label for slide selection and
  announces slide changes only while focus is inside.
- Pause/play is an explicit control; focus or hover pauses autoplay without losing progress;
  pressing play resumes even while the control keeps focus.
- Touch swipes are horizontal (minimum 44px, ignored when vertical) and the carousel uses
  `touch-action: pan-y`, so vertical page scrolling is never trapped. A click fired by the
  swipe itself does not open the slide, but browsers often fire none, so a keyboard or
  assistive-technology click (`detail` 0) is never blocked.
- Animated properties are limited to transform and opacity; the page is never scrolled or
  locked by the hero.

## Performance

- The active hero image stays eager with `fetchPriority="high"` and responsive `sizes`; media
  wrappers keep the layout stable, so the enhancement adds no layout shift.
- No animation library is added; the pointer enhancement only writes CSS variables behind
  `(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)`.
- Before merging, check the built hero with `npm run build` / `npm run preview`: the hero
  remains the LCP element, reduced motion yields a static hero, and there is no horizontal
  overflow at 375px.

## Tests and manual checks

- Component tests: `tests/components/Homepage.test.tsx`,
  `tests/components/product/ProductSlideshow.test.tsx` and
  `tests/components/home/HeroEnhancer.test.tsx`.
- E2E: `tests/e2e/hero.spec.ts` (pause/play, keyboard controls, 44px targets, axe scan, phone
  swipe and overflow, reduced motion, JavaScript disabled) and
  `tests/e2e/story-banner.spec.ts` (scroll-driven animations present with normal motion,
  static with reduced motion, CTA works, axe scan, phone overflow).
- Check by hand on staging: real Shopify hero content in EN/PT/FR, desktop hover/pointer
  motion, phone scroll and swipe, header menu and bag drawer still usable over the hero.
