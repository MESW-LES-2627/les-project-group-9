# Architecture

How the Jeweliette storefront is structured and why. Everything below was checked against
the code; anything that was not is marked **unverified**.

- [Architecture](#architecture)
  - [Stack](#stack)
  - [Request and data flow](#request-and-data-flow)
  - [Routing](#routing)
  - [Shopify APIs and GraphQL](#shopify-apis-and-graphql)
  - [Product customization](#product-customization)
  - [Session and cart](#session-and-cart)
  - [Customer authentication](#customer-authentication)
  - [Customer profile: favorites, fitting room, preferences](#customer-profile-favorites-fitting-room-preferences)
  - [Front-camera try-on](#front-camera-try-on)
  - [Recommendation engine](#recommendation-engine)
  - [Search and filters](#search-and-filters)
  - [Product chatbot (US-072)](#product-chatbot-us-072)
  - [Trending page (US-076)](#trending-page-us-076)
  - [Internationalisation](#internationalisation)
  - [Styling](#styling)
  - [Blog (US-044)](#blog-us-044)
  - [Product care instructions (US-077)](#product-care-instructions-us-077)
  - [Product page (US-079)](#product-page-us-079)
  - [Order ratings (US-058)](#order-ratings-us-058)
    - [Approved rules and requirement clarification](#approved-rules-and-requirement-clarification)
    - [Delivery predicate](#delivery-predicate)
    - [Flow](#flow)
    - [Storage: private metaobjects](#storage-private-metaobjects)
    - [Shopify setup (manual, by a store admin)](#shopify-setup-manual-by-a-store-admin)
    - [Staging verification](#staging-verification)
  - [Rating comments and product reviews (US-059, US-060)](#rating-comments-and-product-reviews-us-059-us-060)
    - [Decisions (2026-11-20)](#decisions-2026-11-20)
    - [Flow](#flow-1)
    - [Storage](#storage)
    - [Shopify setup for comments and reviews (manual, by a store admin)](#shopify-setup-for-comments-and-reviews-manual-by-a-store-admin)
    - [Staging verification for comments and reviews (manual)](#staging-verification-for-comments-and-reviews-manual)
  - [Testing](#testing)
  - [Generated types](#generated-types)
  - [Where do I change X?](#where-do-i-change-x)
  - [Known issues](#known-issues)

## Stack

| Layer | Technology (from `package.json`) |
| --- | --- |
| Framework | Shopify Hydrogen `2026.4.7` on React Router `7.16.0` (framework mode, `hydrogenPreset()`) |
| UI | React 18, TypeScript (strict), Tailwind CSS 4 via `@tailwindcss/vite` (CSS-first, no `tailwind.config`) |
| Build | Vite 8, Shopify CLI (`shopify hydrogen build/dev/preview`) |
| Runtime | Oxygen (Cloudflare-style worker); MiniOxygen locally |
| Tests | Vitest 5 + Testing Library (jsdom), Playwright (Chromium) |
| Node | `^22 || ^24` |

## Request and data flow

```
Request
  └─ server.ts (Oxygen fetch handler)
       ├─ createHydrogenRouterContext()  app/lib/context.ts
       │     ├─ AppSession.init()        app/lib/session.ts  (cookie session)
       │     ├─ getLocaleFromRequest()   app/lib/i18n.ts     (language: cookie → Accept-Language → English)
       │     └─ createHydrogenContext()  → storefront, customerAccount, cart, session, env
       ├─ createRequestHandler()  → React Router
       │     ├─ app/root.tsx loader      header (awaited), footer/cart/isLoggedIn (deferred)
       │     └─ matched route loader/action  app/routes/*.tsx
       ├─ finalizeResponse()      app/lib/response.server.ts (appends the session cookie,
       │                           Vary: Cookie, Accept-Language)
       └─ on 404: storefrontRedirect() (Shopify admin URL redirects)
```

1. **`server.ts`** is the worker entry. It builds the Hydrogen context once per request and
   hands it to React Router through `getLoadContext`. Any thrown error becomes a plain 500.
2. **`app/lib/context.ts`** calls `createHydrogenContext` with the env, a `hydrogen` cache,
   the session, `i18n` and the cart fragment (`CART_QUERY_FRAGMENT` from
   `app/lib/fragments.ts`). It augments `HydrogenCustomCartFragment` so cart calls return the
   codegen'd cart type. `additionalContext` adds `withCache` (the worker cache for non-Storefront
   data, used by the product reviews loader). `SESSION_SECRET` is required.
   The Admin API rating store is created per request from `context.env`
   (`createRatingStore()`), not added to the context.
3. **`app/root.tsx`**
   - `loader`: awaits the `Header` query (shop + `main-menu`). The `Footer` query (`footer`
     menu), `cart.get()` and `customerAccount.isLoggedIn()` are returned as promises
     (streamed). It also returns analytics `shop`/`consent` data, `publicStoreDomain` and
     `locale` (`{code, language, country, tag}`). `Layout` provides it through
     `LocaleContext`, read with `useLocale()`/`useTranslation()`.
   - `shouldRevalidate`: the root reloads only after non-GET submissions or same-URL navigations.
   - `Layout`: renders `<html lang>` from the active locale's BCP 47 tag,
     wraps the app in `Analytics.Provider` → `ProfileProvider` → `PageLayout`.
   - `ErrorBoundary`: a single branded error page with a translated message chosen by
     status (404, other 4xx, 5xx); raw error messages are logged, not shown.
4. **Route loaders** query the Storefront API (`context.storefront.query`) or the Customer
   Account API (`context.customerAccount.query`). Critical data is awaited; secondary data
   (e.g. product recommendations) is returned as a promise and rendered with `<Await>`.
5. **Client-side data** for logged-in features is fetched from JSON routes (`api.*`) by
   `ProfileProvider` and `useFetcher` (see below).

## Routing

- File-based routes from `app/routes/` via `flatRoutes()` in `app/routes.ts`, wrapped by
  `hydrogenRoutes()`, which adds Hydrogen's development-only virtual routes and returns
  the routes unchanged when `NODE_ENV` is `production`.
- Naming follows React Router flat-routes: `.` = `/`, `$param`, `_index`, trailing `_` opts
  out of the parent layout (`account_.login.tsx`), `[...]` escapes characters
  (`[robots.txt].tsx`), `$.tsx` is the splat/404.
- Route types come from `./+types/<route>` (generated by `react-router typegen`).

| Area | Routes |
| --- | --- |
| Home | `_index` |
| Catalog | `collections._index`, `collections.$handle`, `collections.all`, `trending` (US-076), `products.$handle` |
| Search | `search` (regular + predictive via `?predictive`) |
| Cart | `cart` (CartForm actions), `cart.$lines` (permalinks), `discount.$code` |
| Customer | `account` (layout), `account._index`, `account.profile`, `account.addresses`, `account.orders._index`, `account.orders.$id`, `account.$`, `account_.login`, `account_.authorize`, `account_.logout` |
| Personal | `favorites`, `fitting-room` |
| Language | `locale` (POST only: sets the language cookie and redirects back) |
| Feedback | `feedback` (page and form action, US-063) |
| JSON API | `api.profile`, `api.profile.favorites`, `api.profile.fitting-room`, `api.profile.preferences`, `api.profile.preferences.export` (GET, JSON download, US-071), `api.recommendations`, `api.chat` (POST only, chatbot, US-072 and US-073), `api.support-messages` (POST only, message to the team, US-074), `api.order-ratings` (POST only, US-058), `api.rating-comments` (POST only, US-059) |
| Content | `pages.$handle`, `policies._index`, `policies.$handle`, `blogs._index`, `blogs.$blogHandle._index`, `blogs.$blogHandle.$articleHandle` |
| SEO | `[robots.txt]`, `[sitemap.xml]`, `sitemap.$type.$page[.xml]` |
| Fallback | `$` (404) |

## Shopify APIs and GraphQL

- **Storefront API**: products, collections, menus, search, pages, policies, blogs, cart.
  Documents are `#graphql` template strings next to the loader that uses them (in the route
  file or an `app/lib/*.ts` module).
- **Admin API** (ratings, comments and public reviews only, US-058 to US-060): one
  server-side client, `app/lib/ratings/admin-client.server.ts` (configuration, tokens,
  timeout, Workers-safe `fetch`, code-only logs), used by `rating-store.server.ts`,
  `comment-store.server.ts` and `product-reviews.server.ts`. Documents live in
  `app/graphql/admin/` (no codegen project, so they carry no `#graphql` tag and responses are
  checked by hand). Needs `PRIVATE_ADMIN_API_CLIENT_ID`/`PRIVATE_ADMIN_API_CLIENT_SECRET` or
  `PRIVATE_ADMIN_API_TOKEN`.
  The local Journal scripts (`scripts/sync-blog-articles.ts`, `scripts/upload-blog-images.ts`,
  shared code in `scripts/blog-admin.ts`, US-044) also use
  `app/graphql/admin/BlogArticles.ts`, the shared token exchange (`admin-token.server.ts`) and
  `ADMIN_API_VERSION` (`app/lib/admin-api-version.ts`), with their own credentials
  (`BLOG_PUBLISHER_CLIENT_ID`/`_SECRET`). See [blog.md](blog.md).
  The local care script (`scripts/sync-care-profiles.ts`, US-077) uses
  `app/graphql/admin/CareProfiles.ts` and its own credentials
  (`CARE_CONTENT_CLIENT_ID`/`_SECRET`). The plumbing both kinds of script share (dry-run flag,
  domain and credential checks, token, GraphQL caller, safe errors) is
  `scripts/admin-script.ts`, which takes the credential variable names as a parameter and
  never falls back to other credentials. See [care.md](care.md).
- **Customer Account API**: documents live in `app/graphql/customer-account/`. They are
  a separate codegen project (see `.graphqlrc.ts`). Account routes call
  `customerAccount.handleAuthStatus()` (or use the `account` layout loader) before querying.
- **`@inContext`**: Storefront documents declare `$country`/`$language` and
  `@inContext(country: $country, language: $language)`. Hydrogen's storefront client fills
  these variables from `context.storefront.i18n` **only when the caller does not pass
  them** (verified in `node_modules/@shopify/hydrogen/dist`). Passing `language: 'EN'`
  explicitly overrides the active locale.
- **Shared fragments** (`app/lib/jeweliette-catalog.ts`):
  - `JEWELIETTE_PRODUCT_CARD_FRAGMENT`: everything a product card needs (images, media types
    for the 3D marker, options and swatches, price range, `custom.allergens`,
    `custom.product_badge`). Used by collections,
    search, favorites, fitting room and product recommendations.
  - `JEWELIETTE_RECOMMENDATION_PRODUCT_FRAGMENT`: card fields plus the traits used by the
    recommendation engine (`shopify.jewelry-material`, `shopify.watch-material`, category,
    `custom.metal`, `custom.gemstone`, `custom.gem_color`, collections).
  - `JEWELIETTE_MATERIAL_METAFIELD_FRAGMENT`: metaobject references for materials.
  - `JEWELIETTE_CATALOG_FILTER_FRAGMENT`: a filter and its values (labels, counts, swatches)
    as `CatalogFilters` shows them. Used by the collection and Trending queries.
  - Matching TypeScript shapes: `CatalogProduct`, `CatalogProductWithTraits`.
  - Embed a fragment by interpolating it into the document (`${JEWELIETTE_PRODUCT_CARD_FRAGMENT}`).
- **Metafield parsing**: `app/lib/metafields.ts` (normalise text/list metafields),
  `app/lib/materials.ts` (material metaobjects), `app/lib/allergens.ts`,
  `app/lib/customization.ts` (customization options, see below),
  `formatMetafieldValue()` (display list metafields as comma-separated text, and treat
  `null`/`undefined` sentinels as empty). The product page hides "About this piece", Details and
  Materials when they have no content (whitespace/`&nbsp;`-only HTML, empty lists), so an
  empty metafield never renders an empty section. The description is parsed and sanitized in
  the product loader (`parseSafeHtml`) and rendered as nodes (`SafeNodes`), never as raw HTML.
- `app/lib/products.server.ts`: `loadProductsByIds()` loads product cards for a list of
  GIDs (`nodes(ids:)`), used by favorites and the fitting room.

## Product customization

Store admins choose which products can be customized (engraving and gem colour, epic E06)
with product metafields. The product page shows a **Personalize** button next to
Add to bag only for products marked as customizable that have at least one valid option;
it opens the gem colour and engraving choices in a modal, with a photo that follows the
chosen gem and shows the engraving on the plate as it is typed.

| Metafield (namespace `custom`) | Type | Meaning |
| --- | --- | --- |
| `customizable` | True or false | Turns the options on for the product. |
| `customization_gem_options` | **Metaobject reference, list**, to `Gem option` | Gem choices with photos, in button order (first preselected). Replaces `customization_gem_colors` when it has entries. |
| `customization_gem_colors` | Single line text, **List of values** | Older gem list without photos, used only when `customization_gem_options` is empty. Shown as typed (Shopify content, translated in the admin). |
| `engraving_max_length` | Integer (min 1, max 40) | Maximum engraving length. Empty means no engraving. |
| `personalization_color_images` | **Metaobject reference, list**, to `Gem option` | Blank-plate photos per **variant colour**, for products whose colour is a Shopify variant option (e.g. a signet ring in Gold and Silver). Each entry's `name` is the colour value exactly as in the variant option (`Gold`, `Silver`; case is ignored) and its `image` the blank photo. No buttons are shown for these: the colour is picked with the variant swatches (on the page or in the dialog) and the dialog photo follows the selected variant. |
| `personalization_image` | File (image) | Photo of the piece with a **blank plate**, shown in the dialog when the chosen gem has no photo (or the product has no gems). Optional: the variant photo is the last fallback. |
| `engraving_area` | JSON | Where the engraving is drawn on the dialog photos, as fractions of the image: `{"x":0.61,"y":0.65,"width":0.36,"height":0.08,"rotate":-8}`. `x`/`y` are the plate centre, `width`/`height` its size, `rotate` its angle in degrees (negative tilts up to the right, at most ±90). Empty or malformed means no text overlay. |
| `personalization_add_on` | **Product variant** reference (one) | The **personalization charge** (US-028): the variant of a service product (e.g. "Personalização", €10) added once per personalized piece. Empty means personalization is free. Every personalizable product points to the same variant. |

The **`Gem option`** metaobject (type `gem_option`, Storefronts access on) has three fields:
`name` (single line text, required; the button's accessible name and the order's
`Gem color`), `image` (file, images only: the piece with that gem and a blank plate) and
`swatch` (file, images only, optional: a square picture of the gem, shown as the round
choice button; a gem without one shows its name instead).
Each product has its own entries, because the photo shows that product. All photos of a
product should share the same framing, so one `engraving_area` fits them all.

- **Admin setup:** Settings → Metafields and metaobjects → Products → Add definition (and
  Metaobjects → Add definition for `Gem option`). The key must match the table exactly
  (Shopify suggests one from the name; correct it), and each definition needs
  **Storefronts** access, or the Storefront API returns `null`. To measure
  `engraving_area`, open the blank-plate photo in an image editor, read the plate centre
  and size in pixels and divide by the image width and height.
- **Data flow:** `PRODUCT_CUSTOMIZATION_FRAGMENT` (`app/lib/customization.ts`) reads the
  metafields (gem option names and images through `references`, the blank-plate image
  through `reference`); `PRODUCT_FRAGMENT` (`products.$handle.tsx`), the cart check and
  `CART_QUERY_FRAGMENT` (`app/lib/fragments.ts`, both line kinds) all use it.
  `parseGemOptions()` turns the metaobjects into choices (blank names skipped, duplicates
  by slug keep the first); `parseEngravingArea()` and `engravingTextLayout()`
  (`app/lib/customization-preview.ts`) validate the area and turn it into an SVG position
  and font size for the text. The loader calls `parseProductCustomization()` and returns `customization` (or
  `null`). `ProductForm` (keyed by product, so the choice resets on another product) holds
  the shopper's choice and renders a `Personalize` button beside Add to bag (one row, half the width each) that opens
  `PersonalizeDialog.tsx`. No customization control is shown on the page itself.
- **Personalize dialog:** `PersonalizeDialog` (`app/components/product/PersonalizeDialog.tsx`)
  uses the shared `Dialog` shell (focus trap, Escape, backdrop) plus a visible close button.
  **Layout:** on phones everything is stacked (title, photo, choices, add button); from
  `tablet` (50rem) up, when there is a photo, the panel is a two-column grid with the photo
  on the left spanning all rows and the title, choices and add button in the right column
  (the Dialog body uses `tablet:contents` so the photo and the choices become grid cells).
  The dialog keeps one size while the shopper works: the photo is a fixed square (the photo
  covers it with `object-cover` and the engraving SVG uses the matching
  `preserveAspectRatio="xMidYMid slice"`, so photos of different sizes neither resize the
  dialog nor misplace the text), and `EngravingEditor` keeps room for a two-line error and
  always lays out its preview line (hidden while empty), so typing never moves the panel.
  `PersonalizationPreview` shows `customizationPreviewImage()`: the chosen
  gem's photo, else the `personalization_color_images` entry for the selected variant's
  colour (`selectedColorValue()` in `app/lib/options.ts`), else `personalization_image`,
  else the selected variant's photo, and swaps it when another gem is picked (alt text from Shopify, else
  `product.customize.previewAlt*`). With an `engraving_area`, the normalized engraving is
  drawn on the plate in an `aria-hidden` SVG (dark ink multiplied over the metal, so it
  reads as engraved on gold and silver) that shares the image's coordinates, so it
  scales with the photo; invalid text is not drawn, and the editor's text preview stays
  for screen readers and photos without an area. When the product has a colour variant
  option with two or more values (`personalizationColorOption()`), the dialog first shows
  it with `ProductOptionPicker` (`app/components/product/ProductOptionPicker.tsx`; colour
  options, and any option value with a Shopify swatch such as a gem option, are round
  swatches, the rest text buttons; the page itself uses `ProductOptionSelector`, see
  [product-page.md](product-page.md)): picking a value navigates to that variant in
  place (`?Color=Silver&…`, other options kept), so the dialog stays open and its photo,
  price and cart line follow. It then holds the gem colour fieldset (`ProductCustomization.tsx`, first colour preselected;
  gems with a `swatch` are 44px round pictures with the name visually hidden and shown next
  to the legend once picked)
  above the engraving row, then an `Add personalized piece · {price}` button (the piece's
  price plus the personalization charge, see below). The button needs a choice to add (a gem
  colour or a non-empty engraving, i.e. `customizationAttributes()` is not empty) and is
  disabled while the engraving is invalid, the piece is sold out, the allergen profile is
  loading or the add is in flight. A product may have gem colours only or an engraving
  only; the dialog shows just what the product allows. The plain Add to bag button sends
  the piece with no customization attributes. The dialog
  renders in a portal, so its button closes the dialog and clicks a hidden submit button in
  a second `CartForm` (fetcher key `personalized-add-to-bag`) that `ProductForm` renders in
  the page; that button is wrapped in `AddToBagGuard`, so an allergen warning opens on its
  own, never stacked over the dialog. The choice (gem colour and engraving draft) is kept
  while the dialog is closed and reopened on the same product.
- **Section foundation:** `PersonalizationSection`
  (`app/components/product/PersonalizationSection.tsx`) owns the reusable row/editor
  contract described by `PersonalizationGroupBase` and the `PersonalizationGroup` union
  (`app/lib/personalization.ts`). With one group it renders a single open row and no
  section header; with two or more it renders the `Personalize` header, summary rows and
  one open editor at a time. Rows use `errorSummary` for their error state and `PriceDelta`
  for `+€35`/`Included`/`−€35` amounts. Only the `engraving` group exists in this
  iteration; metal, stone and artwork are future groups.
- **Engraving row:** `EngravingEditor`
  (`app/components/product/EngravingEditor.tsx`) renders a single-line input, a
  `used/max` character counter, an error line shown only when invalid, and a live text
  preview. The input has no native `maxLength`: over-limit text is shown with an error and
  the dialog's add button is disabled. The placeholder is limit-aware (`One character` for a
  max of 1, otherwise `Type your engraving`); there is no persistent helper text. Case is
  preserved. Gem colours use the `ProductCustomization` fieldset above this section in the
  dialog; they are not a `PersonalizationGroup` yet.
- **Rules in `parseProductCustomization()`:** returns `null` unless `customizable` is
  `true` and at least one option is valid. Gem colours are trimmed and de-duplicated by slug
  (`value` is the slug, `label` the admin text). Engraving limits that are not positive
  integers are ignored; larger values are capped at `ENGRAVING_LENGTH_CAP` (40).
- **Engraving normalization and security:** `normalizeEngraving()` applies Unicode NFC,
  converts non-breaking spaces, trims and collapses repeated spaces; the editor applies it
  on blur so the input, counter and preview agree. Case is preserved.
  `validateEngraving()` allows letters (including accents), numbers, spaces and
  `' ’ & . , ! ? + - / : ( )`; it rejects emoji, markup, control characters, newlines,
  tabs, zero-width characters and bidi controls. Length is counted in Unicode code points,
  not UTF-16 units. The same helpers run in the cart action.
- **Cart line attributes:** `customizationAttributes()` turns the choice into cart line
  attributes, keyed by `CUSTOMIZATION_ATTRIBUTE`: `Gem color` (the admin label) and
  `Engraving` (normalized; left out when empty). The keys are identifiers in English
  because Shopify shows them as-is at checkout and on the order. The same piece with a
  different customization becomes a separate cart line.
- **Server validation:** the `cart` action passes `LinesAdd` lines to
  `validateCartLinesCustomization()` (`app/lib/customization.server.ts`). For lines with
  customization attributes it loads the variants' product metafields (no cache) and runs
  `validateCustomizationAttributes()`: the product must be customizable, the gem colour must
  be allowed, and the engraving must pass the same normalization/character/length rules. Any
  failure returns 400 with an error code (`errors: [{code}]`) and leaves the cart unchanged.
  `LinesUpdate` requests that set customization attributes are rejected, because the
  storefront never changes a customization after it is added.
- **Shopping bag:** `CartLineItem` lists the gem colour and engraving under the product name
  with `CustomizationDetails` (`app/components/shared/CustomizationDetails.tsx`, built on
  `customizationLineDetails()`), with translated labels; the engraving keeps the
  shopper's case. Its thumbnail is the chosen gem's photo (`customizationLineImage()`,
  matched by the stored `Gem color` label) when the product has one, else the variant
  photo; an optimistic line shows the variant photo until the cart returns. The engraving
  is not drawn on the thumbnail. Shopify checkout and the order keep the variant photo.
- **On the order (US-029):** Shopify copies cart line attributes onto the order line.
  `CUSTOMER_ORDER_QUERY` requests `customAttributes { key value }` on each line item and
  the account order page (`routes/account.orders.$id.tsx`, `OrderLineRow`) renders them with
  the same `CustomizationDetails`, so the bag and the order read alike; other attributes are
  ignored. In the Shopify admin the order shows them as line item properties (`Gem color`,
  `Engraving`) with no setup, because the keys do not start with `_`.
- **Personalization charge (US-028):** any personalization (a gem colour, an engraving or
  both) costs the price of the `personalization_add_on` variant, read from Shopify (so it
  follows markets and currencies; never hard-coded). The dialog shows it as a
  `Personalization +€10` row (`PriceDelta`) and the add button shows the total
  (`personalizedPiecePrice()` in `app/lib/personalization.ts`); the plain Add to bag keeps the
  variant price. The add button is disabled while the charge variant cannot be sold.
  The charge is a **child cart line** of the piece (`CartLineInput.parent`), added by the
  server, never by the browser: after every `LinesAdd`, `LinesUpdate` and `LinesRemove`
  the cart action runs `syncPersonalizationAddons()` (`app/lib/personalization-addon.server.ts`),
  which reads the full cart with `cart.get()` (mutations answer with Hydrogen's short mutate
  fragment, without lines) and applies `planPersonalizationAddonSync()` (`app/lib/personalization-addon.ts`, pure):
  each personalized piece gets exactly one charge line with its quantity, and charge lines
  without a personalized parent are removed. This is needed because Shopify does not keep
  child lines in step (checked on the Storefront API on 2026-11-30: a parent quantity change
  does not reach the child, and a child can be changed or removed on its own; removing the
  parent removes its children). The bag shows the charge small, under the piece's price in
  the piece's own block (`Customization +€10`, via `splitChildLines()` and `PriceDelta`), with
  no link or quantity/remove controls (`isChildCartLine()` in `app/lib/cart-lines.ts`); other
  child lines (bundle components) stay nested below the piece. Also,
  the header badge counts pieces, not charge lines (`cartItemCount()`). Checkout and the
  order show the charge as its own line. **Limit:** the sync runs in this storefront's cart
  action; a client calling the public Storefront API directly could still change the cart,
  and only a Shopify cart/checkout validation Function could enforce the charge there.
- **Charge setup in Shopify:** create a product (e.g. "Personalização") priced at the charge,
  not a physical product, without inventory tracking, available on the storefront's sales
  channel and kept out of collections; create the product metafield definition
  `custom.personalization_add_on` (Product variant, one, Storefronts access) and set it on
  each personalizable product to that product's variant.
- **Hidden from product lists:** the charge product must stay published (the cart adds its
  variant), so give it the tag **`personalization-addon`** in Shopify
  (`PERSONALIZATION_ADDON_TAG`, `app/lib/personalization-addon.ts`). `products(query:)`
  lists (home best-sellers, `/collections/all`, recommendation candidates) pass
  `tag_not:personalization-addon`; search, predictive search and product recommendations
  cannot filter by tag, so their loaders drop it with `withoutPersonalizationAddon()`
  (`tags` is in `JewelietteProductCard` and `PredictiveProduct`). Its product URL still
  opens; nothing links to it.
- **Not done yet:** metal/stone/artwork groups and the 3D preview (US-027).

## Session and cart

- `AppSession` (`app/lib/session.ts`) wraps React Router's cookie session storage: a cookie
  named `session`, `httpOnly`, `sameSite: lax`, `path: /`, signed with `SESSION_SECRET`.
  `server.ts` commits it when `isPending`. The Customer Account client keeps its tokens in
  this session under the key `customerAccount` (Hydrogen's `CUSTOMER_ACCOUNT_SESSION_KEY`).
- The cart is Hydrogen's `context.cart`. The cart ID cookie is set with
  `context.cart.setCartId()`. The `cart` route action switches on `CartForm.ACTIONS`
  (lines add/update/remove, discount codes, gift cards, buyer identity).
- The cart UI renders in two layouts (`CartMain layout="aside" | "page"`): the drawer in
  `PageLayout` and the `/cart` page. Optimistic updates use `useOptimisticCart`.

## Customer authentication

Customers sign in with **Shopify Customer Accounts** through Hydrogen's `customerAccount`
client; the storefront has no password, identity store or account linking of its own.

- `account_.login.tsx` calls `customerAccount.login()`, which redirects to Shopify's hosted
  login page. It forwards the optional `acr_values`, `login_hint`, `login_hint_mode` and
  `locale` query parameters and the storefront country.
- **Return destination (US-078).** Hydrogen stores where to go after login: `return_to`
  (or `redirect`) when it is same-origin, otherwise the `Referer` header, which it does
  not check. So the login loader first runs `resolveLoginReturnTo()` (`app/lib/redirect.ts`):
  a same-origin `return_to`, else the path of a same-host `Referer`, else `/account`; auth
  routes are never a destination. When the URL does not already carry that value it
  redirects once to `/account/login?return_to=<safe path>` (other parameters kept), so
  Hydrogen never sees an unchecked target. Logged-out favorites and fitting-room buttons
  and pages link with `loginUrl(<current path>)` so the shopper returns where they were.
- `account_.authorize.tsx` completes the OAuth callback; the tokens are kept server-side in
  the cookie session (see [Session and cart](#session-and-cart)).
- `account_.logout.tsx`: POST calls `customerAccount.logout()`; GET redirects home.
- `account.profile`, `account.addresses` and the `account.$` catch-all call
  `customerAccount.handleAuthStatus()` (redirect to login when signed out); the `account` layout
  and order routes go straight to `customerAccount.query()` with the session's token. The `api.*`
  profile and rating endpoints check `isLoggedIn()` and answer 401 instead.
- The `account.profile` name form requires both first and last name.
  `validateCustomerName()` (`app/lib/profile/customer-name.ts`) trims them and returns a
  `required` code per blank or missing field; the action then answers 400 with
  `fieldErrors` and does not call Shopify. The inputs are `required` in the browser too,
  but the server check is what counts (it also covers names made only of spaces).
  A customer created through Google sign-in has no name until they fill in both.
- **Sign-in methods are configured in the Shopify admin, not in code.** Sign in with Google
  (US-078) is Shopify Customer Accounts' social sign-in: Settings → Customer accounts →
  Authentication → Google. An authorized administrator creates a Google Cloud OAuth client
  (type "Web application", with the JavaScript origin and redirect URI shown on that Shopify
  page), pastes its client ID and secret into Shopify, and publishes the Google app. The
  credentials live only in Shopify and Google Cloud, never in this repository or `.env`.
  Google appears on the hosted login next to Shop and the email code; the storefront needs
  no change for it. Shopify matches the account by email (an existing customer profile
  keeps its orders and saved data; a new email creates a profile); the storefront does no
  linking of its own. Cancelling on Google returns to the hosted login, where the email code
  is still offered. See [Shopify: Sign in with Google](https://help.shopify.com/en/manual/customers/customer-accounts/sign-in-options/social-sign-in/google).
- Verified on staging by hand (desktop and phone): Google button shown, sign-in returns to the
  storefront with a session, an existing customer's data is kept, Back from Google returns to
  the hosted login, logout ends the session. Cancelling on Google's consent screen (shown only
  the first time an account consents) was not checked. The navigation part is repeatable with
  `npm run test:staging:google-sign-in` (see [testing.md](testing.md)).

## Customer profile: favorites, fitting room, preferences

These features are available to logged-in customers only. They are stored as JSON customer
metafields (namespace `custom`) through the Customer Account API.

| Metafield | Parser / limits | Endpoint |
| --- | --- | --- |
| `custom.favorites` | `profile/schema.ts`, max 500 GIDs | `POST /api/profile/favorites` `{add?, remove?}` |
| `custom.fitting_room` | `profile/fitting-room.ts`, max 50 **variant** GIDs (one per colourway) | `POST /api/profile/fitting-room` `{add?, remove?}` |
| `custom.preferences` | `profile/preferences.ts` (allergies, skin tone/undertone, ring sizes per finger, preferred materials/colours/gemstones) | `POST /api/profile/preferences` (update); `DELETE` deletes all preferences (US-071) |

- **Fields** (Template Method): each metafield is a `ProfileField` subclass
  (`profile/profile-field.ts`). The base class's `nextValue(profile, change)` is the shared
  update algorithm (take the current value, merge the change, serialize); subclasses supply
  the steps and the metafield `key`. `ProductIdList` adds the list behaviour from
  `list-schema.ts` (dedupe, add to front, remove, cap) and is extended by `FavoritesList`
  (`schema.ts`) and `FittingRoomList` (`fitting-room.ts`), which only set the key and cap.
  `PreferencesField` (`preferences.ts`) merges a partial profile. The older functions
  (`parseFavorites()`, `applyFittingRoomOperation()`…) delegate to these instances.
- **Server** (Repository): `CustomerProfileRepository` (`profile/customer.server.ts`) reads
  the whole profile (`CUSTOMER_PROFILE_QUERY`) and `update(field, change)` writes one field
  with `metafieldsSet`, so a new profile field needs no repository change. The routes call
  `readCustomerProfile()`, `updateCustomerFavorites()`, `updateCustomerFittingRoom()` and
  `writeCustomerPreferences()`, which use the repository. `profile/operation.server.ts`
  validates list operations (method, login, JSON, product-GID format, size cap).
- **Client**: `ProfileProvider` (`profile/ProfileProvider.tsx`) loads `GET /api/profile`
  once on mount and exposes optimistic toggles. If a write returns 401, it reloads the profile.
  `useFavorites()` (`lib/favorites.ts`) and `useFittingRoom()` (`lib/fitting-room.ts`)
  are thin views over it.
- **Fitting-room gate** — the fitting room exists to try pieces on and stores **variant
  GIDs** (one entry per colourway), so a clear and a pink variant can live side by side.
  Only variants with try-on data (`resolveTryOn(product, variant)`, i.e. Earrings/Necklaces
  with a transparent overlay on the variant) can enter: the product page hides the hanger
  otherwise (`FittingRoomButton canTryOn`) and `POST /api/profile/fitting-room` validates
  the added variant ids against the Storefront API (400 with an error code otherwise).
  Sold-out variants may be viewed and tried on; only Move to cart is disabled. Removal is
  always allowed. Entries that stop being eligible (overlay removed, category changed,
  product unpublished) are **pruned when the profile loads** (`pruneFittingRoom` in
  `lib/profile/fitting-room-gate.server.ts`), and legacy product GIDs simply stop parsing
  into the variant list, so old entries disappear immediately. The prune is skipped when a
  variant still has an overlay but no recognised category: that is the signature of a
  catalogue/localization regression, and deleting the shopper's wardrobe would be worse than
  keeping an entry that cannot be tried on. If an unsupported entry still reaches the page
  (for example the overlay changed between the prune and the load), the loader returns it
  with `tryOn: null` and the view lists it with a **No 3D** marker instead of hiding it; it
  cannot be selected for a look.
- **Pages**: `/favorites` and `/fitting-room` render client-side. They call their own loader with
  `?ids=` from the profile state (`useFetcher`); favorites load product cards via
  `loadProductsByIds`, the fitting room loads variant entries via `loadVariantsByIds`
  (`lib/variants.server.ts`). The `fitting-room` action adds the **stored variant** to the
  cart and removes it from the fitting room.
- **Fitting room view** (`components/fitting-room/FittingRoomView.tsx`) lists one row per
  **variant** (product title + colour, variant image and price): rows can be selected,
  moved to the cart or removed, and sold-out rows keep Move to cart disabled. Selection is
  explicit (nothing is selected on open); the checkboxes feed the look builder on the right,
  and pieces without a model are disabled and marked **No 3D**. The look builder shows the
  selected pieces and one **Try on the look** action (`FittingRoomLookTryOn.tsx`) that opens
  a single try-on session with every selected piece that has an overlay. The look link
  carries the selected variant ids (`lookTryOnLink`), so the desktop QR reproduces the same
  set on the phone.
- **Allergens**: `useAllergenMatches()` compares product allergens with the customer's
  allergies. `AllergenBadge` and `AddToBagGuard` (a confirm dialog before adding) use it.
  The comparison only uses the product's `custom.allergens` metafield as entered in
  Shopify: a product without that data shows no warning, so the absence of a warning is not
  evidence that a piece is free of an allergen.
- **Ring sizes**: `RingSizeForm` (account) and `RingSizeHelp` (product page, ring products
  only; `profile/ringCategory.ts`).

## Front-camera try-on

A shopper can try earrings and necklaces on with the phone camera (US-017). It is not AR
surface placement: the piece is drawn on a live selfie face.

- **Gate** — `app/lib/try-on/catalog.ts`: the product's taxonomy category must be
  **Earrings** or **Necklaces** **and the selected variant** must have `custom.try_on_overlay`
  (a transparent PNG in Files). The category is matched by its taxonomy GID
  (`app/lib/taxonomy.ts`), not by `category.name`, because Shopify localises the name
  (`Earrings` → `Brincos` → `Boucles d’oreilles`); the English name is only a fallback when
  a caller has no id. There is no product-level fallback: colours are independent, so
  a product whose clear variant has an overlay and whose pink variant does not shows Try on
  (and the hanger) only for clear. `custom.try_on_size_cm` on the variant sets the piece's
  real width (default 2 cm earrings, 16 cm necklaces). Overlay URLs are loaded with
  `?cors=1` (`try-on/url.ts`) so the product page's cached `<img>` cannot taint the canvas.
  The page derives the piece from the **optimistic** selected variant, so the buttons swap
  the instant a swatch is tapped.
- **True size** — the necklace is scaled against the shopper's estimated **shoulder
  width** (`38 cm ÷ 14.5 cm` face ratio, since the FaceLandmarker has no shoulder
  landmarks), the earrings against the face width, so both keep their real proportions.
  The number cannot be derived from the image, so `custom.try_on_size_cm` must be the real
  width of the **trimmed cut-out** (a pendant-only cut-out is a few centimetres; a cut-out
  that includes the whole chain is ~40 cm). The size lives on the variant together with the
  overlay, so each colour is calibrated independently. Shoppers can still drag/resize in
  photo mode.
- **Device** — `try-on/device.ts` reads `Sec-CH-UA-Mobile` then the user agent in the
  product loader; phones open the camera dialog and computers the QR dialog. iPadOS's
  desktop user agent is refined client-side with `maxTouchPoints`.
- **Runtime** — `@mediapipe/tasks-vision` (FaceLandmarker, 478 landmarks) is imported
  lazily when the dialog opens. The classic loader (`vision_wasm_internal.js`), the WASM
  binary and the model (`app/assets/models/face_landmarker.task`) are imported with Vite's
  `?url` (`app/lib/try-on/assets.ts`), so Vite emits them under hashed `/assets/…` names
  next to the app's JS/CSS and Oxygen serves them with the right MIME type and an immutable
  cache. They used to be unversioned `public/` files; the Oxygen deployment answered a
  missing public path with its HTML 404 page, which aborts the WASM fetch with
  `both async and sync fetching of the wasm failed`. The dialog tries the GPU delegate and
  falls back to CPU. The **classic** loader is used (`vision_wasm_internal.js`, passed to
  `FaceLandmarker.createFromOptions()` in an explicit fileset): the ES-module variant is
  evaluated as a classic script and fails at runtime with `ModuleFactory not set.` The camera
  is requested **inside the shopper's tap** (`requestCamera()` is called from the button
  handler, before React updates): iOS
  Safari ties `getUserMedia` to the user gesture, so a request from an effect can be silently
  refused. QR deep links have no gesture, so they open the dialog with an "Open camera"
  button; `cameraSupport()` catches in-app browsers without `getUserMedia` and non-HTTPS
  pages. `attachCameraStream` attaches the stream to the **visible** `<video>` preview and
  starts playback without awaiting it (Safari can leave `play()` pending and then release
  the camera); an `AbortError` is retried once after `canplay`, and a track that ends is
  reported so the dialog can offer a retry. **The preview is the video element** — iOS
  releases the camera of a hidden one — and the piece is painted on a transparent canvas on
  top (`drawOverlays`); the landmarker joins later and the status reads `preparing` until
  then, because the WASM download would otherwise delay the camera by several seconds.
  `try-on/preload.ts` warms the WASM, the model and the JS chunk on idle on phones (and on
  hover/focus on desktop) **and compiles the shared landmarker** before the tap
  (`getFaceDetector()` caches one instance for the page, closed on `pagehide`), so opening
  the dialog only starts the camera. The CSP in `app/entry.server.tsx` allows
  `'wasm-unsafe-eval'` in `script-src` and `'self' blob:` in `worker-src` (MediaPipe
  compiles in a worker on some Safari versions). `attachCameraStream` sets
  `playsinline`/`webkit-playsinline`/`muted` **before** `srcObject`; the modal defers the
  camera release by one tick so React StrictMode's simulated unmount does not stop and
  reopen the hardware camera. When the camera or the WASM fails, the banner shows the
  translated message **plus the raw `Name: message`** so a phone can report the cause. A
  failed landmarker creation probes the three asset URLs (HTTP status and content type) and
  logs the result, and the banner's detail includes the short summary, so a deployment that
  serves HTML instead of the WASM is identifiable without a debugger.
- **Geometry** (`try-on/anchors.ts`, pure, pixel space): earrings are top-centre anchored at
  landmarks 177/401, pushed outwards to the lobe by `EAR_OUTWARD_RATIO` (4 % of the face
  width, along the face's lateral axis) and lifted along the face's vertical axis by
  `EAR_LOBE_LIFT_RATIO` (3 % of the face width), since the mesh's cheek point sits below the
  lobe; the ear with the smaller
  `|earX − noseX|` is hidden when the head turns (3-frame hysteresis). Necklaces anchor their
  **top centre** at the neck base (0.18 face widths below the chin) and are masked by
  MediaPipe's face oval (`evenodd`), so the chain arcs around the neck and never crosses the
  face. Jitter is
  handled in three layers: a 3-sample weighted anchor buffer (0.5/0.3/0.2, ~66 ms) rejects
  one-frame landmark spikes, an exponential filter removes the rest (90 ms; 130 ms for the
  necklace, whose chin/chest anchor is noisier), and a large jump is clamped to 15 % of the
  reference width per frame instead of teleporting. When the face is briefly lost the last
  placement is kept for 250 ms so the piece does not flicker. `try-on/frame.ts` turns one
  landmark set into **all the overlays of a look**: necklaces are planned first (longest
  first, so shorter chains sit on top), then every earring. Each planned overlay carries its
  piece id, slot (`earA`, `earB`, `necklace`) and its own smoothing reference width (face for
  earrings, shoulders for necklaces), so mixed looks filter correctly. Multiple earrings of
  the same ear are **stacked**: the first sits on the lobe and each next one is lifted by
  `EAR_STACK_GAP_RATIO` (5.5 % of the face width) along the face's vertical axis, simulating
  several piercings without any catalog change. `try-on/render.ts` paints each layer with its
  own PNG on the transparent canvas (and the full frame for photos).
- **Many pieces** — `TryOnPiece` carries the variant id, and the dialog takes `pieces[]`.
  `loadTryOnOverlays()` fetches every PNG in parallel and drops a piece whose overlay is
  opaque or cannot load, so one bad file does not block the rest of the look; when nothing is
  usable the dialog shows the unavailable/failure message. `CameraStage` and `PhotoFallback`
  read the loaded pieces from props/refs, key their smoothing state by `id:slot` and never
  restart the camera when another piece joins.
- **Photo fallback** — `PhotoFallback` decodes a picked image, switches the landmarker to
  `IMAGE` mode and composes the same overlays. Nothing is uploaded; the camera and photos
  stay in the browser. The composed look can be dragged (pointer or arrow keys) and resized
  with the − / + buttons, and "Reset position" returns to the face-based placement; this
  covers poses, crops and necklace lengths the automatic anchor cannot know. The overlay is
  checked for real transparency client-side (`try-on/overlay.ts`); an opaque PNG shows
  "not available" instead of a rectangle.
- **UI** — `components/try-on/TryOnLauncher.tsx` owns the shared entry-point behaviour
  (camera/QR mode, preloading every overlay, the camera request inside the tap, and the
  `?tryOn=1` deep link). On the product page, Try on is one of the outlined secondary
  actions under Add to bag (US-079): `TryOnButton`, a thin launcher wrapper for one piece,
  takes the product page's secondary style. The fitting
  room uses the same launcher for the **whole selected look** (`FittingRoomLookTryOn.tsx`);
  its QR link includes the selected variant ids, so scanning it preselects the same pieces
  on the phone. The dialog title and copy switch between the single-piece product strings
  and `tryOn.look*` when no product title is passed. The PNGs are preloaded and cached
  (`try-on/overlay.ts`) while the shopper browses, the dialog shows the live preview as soon
  as the stream is ready, and the pieces join when the PNGs and landmarker arrive — neither
  restarts the camera (the stages read them from refs). A skeleton block is rendered during
  the initial permission handshake. A `?tryOn=1` link opens the dialog after a QR scan and is
  then removed from the URL.
- **Copy** — `product.tryOn*` and `tryOn.*` keys in all three dictionaries.


## Recommendation engine

- `GET /api/recommendations?limit=N` (1–12, default 4); private, `no-store`.
  It returns nothing for logged-out customers or customers without favorites or preferences.
- `recommendation/catalog.server.ts` loads up to 250 best-selling candidates with
  `JEWELIETTE_RECOMMENDATION_PRODUCT_FRAGMENT` (`CacheShort`).
- `recommendation/traits.ts` turns products into `ProductTraits`.
  `recommendation/signals.ts` derives weighted signals from favorites and preferences.
  `recommendation/weights.ts` holds the trait weights.
  Skin tone and undertone: products have no skin-tone trait (`skinTones` is always empty),
  so the stored **skin tone has no effect** on suggestions (`hasRecommendationPreferences()`
  ignores it). The **undertone** is matched against a heuristic derived from the product's
  metal/colour values (`gold` → warm, `silver` → cool, `undertonesFromMetal()` in
  `traits.ts`). Try-on does not read either value.
- `recommendation/signal-source.ts` (Strategy pattern): the `SignalSource` interface
  (`collect()` returns signals) and its implementations `FavoritesSignalSource` and
  `PreferencesSignalSource`, which wrap the functions in `signals.ts`. A new kind of signal
  (e.g. recently viewed products) is a new `SignalSource`; the engine does not change.
- `recommendation/engine.ts` (pure): `RecommendationEngine` takes its signal sources plus
  options (`excludedIds`, `fallbackToPopular`) and `recommend(products, limit)`:
  1. Drops excluded products and anything matching a negative signal (allergies).
  2. Scores the rest by matching positive signals.
  3. Sorts by score, keeping catalog order on ties.
  4. Falls back to the first candidates ("Popular piece") when nothing scores and the
     fallback is enabled.

  `recommendProducts()` (used by `api.recommendations`) builds the engine with a favorites
  and a preferences source, excludes the favorites and enables the fallback only when there
  are favorites.
- UI: `components/product/RecommendedProducts.tsx` fetches the endpoint with `useFetcher`.
  Product pages also show Shopify's `productRecommendations` (separate query in
  `products.$handle.tsx`).

## Search and filters

- `/search` loader: `?predictive` → `predictiveSearch` (header search drawer, via
  `SearchFormPredictive`/`SearchResultsPredictive`, which share the fetcher key `search`).
  Otherwise it runs the regular search with product filters and pagination.
- `readCatalogFilters()` (`app/lib/search.ts`) is shared by `/search`,
  `/collections/$handle` and `/trending`. It parses repeated `filter` params (JSON `ProductFilter`, at most 20,
  whitelisted keys only) and `priceMin`/`priceMax`. Invalid input throws a 400.
- UI: `components/collections/CatalogFilters.tsx` (facets + sort) and `PriceRange.tsx`
  (dual-handle price range). `components/collections/CollectionProducts.tsx` is the whole
  collection listing (toolbar, piece count, product card grid, "no pieces" message and
  Hydrogen `<Pagination>` with Load previous / Load more), shared by `/collections/$handle`
  and `/trending`. Collection sort options are `CATALOG_SORT_OPTIONS` in
  `app/lib/catalog-sort.ts`; `resolveCatalogSort()` falls back to `featured` (the
  collection's default order in the admin) for unknown or disallowed values.

## Chatbot (US-072 to US-074)

`POST /api/chat` (`app/routes/api.chat.tsx`) answers product questions. It extracts
search terms (`app/lib/chat/question.ts`, EN/PT/FR stopwords) and detects best-selling
questions (ranked via `products(sortKey: BEST_SELLING)`), retrieves up to 8 Shopify products
(`search(types: [PRODUCT], unavailableProducts: SHOW)` in the active language/country, or the
best-selling list), ranks named-product matches locally (`answer.ts`), then either asks
Gemini for a grounded answer from the top 6 records (with `bestSellerRank` for best-selling
questions)
(`llm.server.ts`, only if `CHAT_LLM_API_KEY` is set) or uses the deterministic top-3
product fallback. Model JSON is validated and handles are mapped back to trusted Shopify
records; unknown/malformed/insufficient answers become `{kind: 'unknown'}`, provider
failures fall back to product cards. Bodies are capped at 4096 bytes, messages at 300
characters; responses are `private, no-store`. `ChatWidget`
(`app/components/chat/ChatWidget.tsx`) is mounted in `PageLayout` and uses the shared
`Dialog`.

`app/lib/chat/intent.ts` first decides what a question is about. Shipping, returns
and sizing questions quote the store policy or the `size-guide` page
(`store-info.ts`, never reworded by the model); order questions link to the login or
the orders page without reading order data (US-073). A shopper who wants a person, or
gets no answer, can send a message: `POST /api/support-messages` validates it
(`app/lib/support/message.ts`) and saves a private `support_message` metaobject
through the Admin client shared with the ratings (`message-store.server.ts`, US-074).
See [chatbot.md](chatbot.md), including the Shopify setup. A read-only check on 2026-12-18
found the `support_message` definition in the project store, with Storefronts access
`NONE` and one entry (not read).

## Store feedback (US-063)

`/feedback` (`app/routes/feedback.tsx`), linked from the footer on every page, lets a shopper
send feedback about the store: a message and an optional email. The page posts a plain form
to its own action, so it works without JavaScript. The action checks the origin, the size
(16 KB), a honeypot, `parseFeedback()` (`app/lib/feedback/feedback.ts`, also run by the form)
and a cooldown of five sends per hour kept in the session cookie. It then saves a private
`store_feedback` metaobject under a neutral `feedback-<uuid>` handle (one retry if Shopify
reports it taken) through the ratings Admin client (`feedback-store.server.ts` →
`createPrivateEntry()` in `app/lib/ratings/private-entry.server.ts`, shared with the US-074
messages) and redirects (303) to the page, which shows a one-time confirmation. Only error
codes are logged. The team reads and triages entries in the Shopify admin. The definition
must have **Storefronts access off**: the public Storefront token is in every page, so a
public-read definition would expose the feedback and the emails. See
[feedback.md](feedback.md), including the definition to create by hand and its verification
on 2026-12-18.

## Trending page (US-076)

`/trending` (`app/routes/trending.tsx`) shows the store's **editorial** Trending selection:
the Shopify collection with handle **`trending`** (`TRENDING_COLLECTION_HANDLE` in
`app/lib/trending.ts`). The store admin chooses its products and their order in the Shopify
admin (Products → Collections → *Trending*: a manual collection, sort "Manually", or any
sort the admin picks); the app neither picks nor ranks products (no tracking, popularity
scoring or personalisation).

- **Data:** one Storefront query (`TrendingCollection`, `JEWELIETTE_PRODUCT_CARD_FRAGMENT`),
  12 products per page, cursor pagination with `getPaginationVariables()` like collection
  pages, so "Load more" continues after the last loaded product without gaps or repeats.
  The default sort is `featured` (`COLLECTION_DEFAULT`, the admin's order). The toolbar offers
  the collection filters and the collection sorts except "For you" (`TRENDING_SORTS`).
  Queries use Hydrogen's default sub-request cache, as collection pages do, so a change in
  the admin shows once that cache and Shopify's own propagation have refreshed.
- **States** (`trendingStatus()`): `ready` (listing; filters that match nothing show the
  usual "no pieces" message), `empty` (the collection has no products: 200 with an empty
  state), `missing` (no published `trending` collection: 404 with a "not available yet"
  state), `unavailable` (the Storefront query failed: 503, `Cache-Control: no-store`, an
  error state with a Try again link). None of them shows another collection or the full
  catalogue.
- **Navigation:** the fallback header menu links Trending to `/trending`;
  `/collections/trending` redirects (302) to `/trending` with the same query string, so a
  Shopify `main-menu` item that links to the collection also opens the dedicated page.
- **Text:** the heading and description are the collection's title and description
  (Shopify content, translated in the admin, English fallback); the eyebrow, states and
  meta fallbacks are `trending.*`, `menu.trending` and `meta.trendingDescription`.

## Internationalisation

See [i18n.md](i18n.md). Supported languages are English (`en`, default), European
Portuguese (`pt`) and French (`fr`), all defined in `LOCALES`. `getLocaleFromRequest()` resolves the language on the server: an
explicit choice in the `jeweliette_locale` cookie (set by `POST /locale`), then the
browser's `Accept-Language`, then English. The country sent to Shopify is a separate
setting (`US`); it never follows the language. All interface text comes from the typed
dictionaries in `app/lib/messages/{en,pt,fr}.ts` via `useTranslation()` (components),
`translatorFor()` (loaders and actions) and `translatorFromMatches()` (`meta`). Prices use
`app/components/shared/Money.tsx`, and dates and lists use `formatDate()`/`formatList()`, all
with the active locale. Shopify content is translated in the Shopify admin (see
[i18n.md → Shopify administration setup](i18n.md#shopify-administration-setup)).

## Styling

- Tailwind 4, CSS-first: theme tokens live in the `@theme` block of
  `app/styles/tailwind.css`. That file is loaded as a `<link>` from `root.tsx`.
  - Colors: `primary`, `secondary`, `cream`, `paper`, `ink`, `bark` (the site-wide hover
    shade, a softer brown than `ink`), `line`.
  - Fonts: `font-display` (Playfair Display), `font-sans` (DM Sans), loaded from Google Fonts in `root.tsx`.
  - Breakpoints: Tailwind defaults plus `xs` (27rem) and `tablet` (50rem). See [responsive.md](responsive.md).
  - Shadows `shadow-stack`, `shadow-toast`; easing `ease-jewel`.
- The root font size is 87.5% (14px), or 93.75% from 1700px, so `rem`-based utilities are
  smaller than Tailwind's defaults.
- Reusable class strings for account forms live in `app/lib/account-ui.ts`.
- `prefers-reduced-motion` disables animations globally. `:focus-visible` has a global outline.
- Icons: `components/shared/Icon.tsx` (inline SVG set). Prices: `components/shared/Money.tsx`
  (locale-aware; use it instead of Hydrogen's `<Money>`).

## Blog (US-044)

The blog routes (`blogs._index`, `blogs.$blogHandle._index`, `blogs.$blogHandle.$articleHandle`)
read blogs and articles from the Storefront API in the active language; missing blogs and
articles answer 404. Article HTML is rendered through an allow list (`lib/safe-html.ts`,
`components/shared/SafeHtml.tsx`), never injected; restricted `data-*` attributes select figure
layouts, ratios, image slots (empty slots render a hidden placeholder) and pull quotes. The
footer links to the Journal (`JOURNAL_BLOG_HANDLE`, `lib/blog/journal.ts`). Local English
articles in `content/blog/journal/` are synced to Shopify by `npm run blog:sync` (creates
unpublished, updates managed fields) and their images uploaded by `npm run blog:images`; both
are dry runs unless `--write`. Details, setup and manual steps: [blog.md](blog.md).

## Product care instructions (US-077)

The product page shows a **Care instructions** section (`components/product/CareInstructions.tsx`,
a `ProductDisclosure` under the purchase actions since US-079).
Its content is a Shopify `jeweliette_care_profile` metaobject referenced by the product
metafield `jeweliette.care_profile` (Storefront API, `@inContext`). Only profiles whose
`approved` field is `true` are shown; without one, the loader looks up an approved general
fallback (`care.server.ts`, one extra Storefront query only in that case), and otherwise the
page shows a translated contact-for-advice message. Watch water guidance is shown only from
the approved profile of a product in the Watches taxonomy category. Rules are in
`app/lib/care/care.ts` and return codes and Shopify text only. The model is created and the
reviewed profiles are loaded unapproved by the local `npm run care:sync` script
(create-only, dry run unless `--write`). Details, approval workflow and limitations:
[care.md](care.md).

## Product page (US-079)

`routes/products.$handle.tsx` composes the page from `components/product/`:
`ProductMediaGallery` (editorial image layout, rail, hover zoom, lazy `ProductZoomViewer`,
3D tile), the purchase panel (`ProductOptionSelector` radio groups inside `ProductForm`,
secondary actions, `ProductInfoPanel` with `ProductDisclosure` sections and
`CareInstructions`), `ProductAbout` and `CompactPurchaseBar`. The pure rules (image order,
layout, material thumbnails, option kinds, zoom keys) live in `app/lib/product-page/`.
There is still one variant state (the URL, `useOptimisticVariant`) and one Add to bag
(`ProductForm` + `AddToBagGuard`); the compact bar only clicks that button. Design, data
rules, budgets and manual checks: [product-page.md](product-page.md).

## Order ratings (US-058)

A signed-in shopper gives each distinct product of a **fully delivered** order a 1–5 star
rating from the order page (`/account/orders/:id`). A rating is final: it can be read back
but never changed, replaced or deleted by the storefront.

### Approved rules and requirement clarification

The project owner approved these rules on 2026-11-20 to resolve "Verified-buyer rule to
confirm (see Q2)" in issue #79. Q2 itself is not written down in the issue or in this
repository; the decision below is the reference.

- **Entry point:** the order-detail page in the Hydrogen account area. The original
  acceptance criterion says "when I open its page" (the product page); the owner approved
  the order page instead. The product page has **no** rating control, and the issue text was
  not changed.
- **Who:** only a signed-in customer. Identity comes from the Customer Account session on
  the server; customer IDs, emails or "verified" flags sent by the browser are ignored. The
  order must be one that Shopify returns for that customer's account when the rating is
  made (Shopify returns `null` for anyone else's order). There is no email matching.
- **When:** only after the **whole order** is confirmed delivered (predicate below).
  Payment status, refunds and returns are **not** part of the rule: they are neither
  queried nor checked, a later return or refund does not remove the right to rate, and it
  does not change or delete a saved rating.
- **What:** exactly one rating per customer + order + distinct product (grouped by Shopify
  product ID; several units or variants of a product give one rating). The same product in
  another delivered order can be rated again for that order. Lines without a product ID
  (deleted products, custom items) cannot be rated.
- **Later stories:** comments (US-059) and showing ratings, averages and comments to other
  shoppers (US-060) are described in
  [Rating comments and product reviews](#rating-comments-and-product-reviews-us-059-us-060).
  Sorting and filtering are in [Sort and filter reviews](#sort-and-filter-reviews-us-061).
  Still out of scope: a moderation screen in the app (US-062;
  comments are reviewed in the Shopify admin for now). Store feedback (US-063) is separate:
  see [Store feedback](#store-feedback-us-063). No
  `reviews.rating`/`reviews.rating_count` metafields are written.

### Delivery predicate

`isOrderFullyDelivered()` (`app/lib/ratings/delivery.ts`), from Customer Account API data:

1. `Order.fulfillmentStatus` is `FULFILLED` (necessary, not sufficient), and
2. every line item with a quantity is covered, unit for unit, by fulfillments whose
   `status` is `SUCCESS` **and** whose `latestShipmentStatus` is `DELIVERED`
   (`fulfillmentLineItems.quantity` summed per line, so split shipments count only when
   each one is delivered).

Not accepted as delivery: `FULFILLED` alone, a `SUCCESS` fulfillment without a shipment
status, tracking information, estimated delivery dates, elapsed time, `PICKED_UP` (local
pickup) and any other shipment status. Missing quantities count as zero. Fulfillments that
are cancelled, failed, pending or open add nothing, so a split order stays locked until
every shipment holding one of its units is delivered. No payment, refund or return data is
queried (`financialStatus`, `refunds`, `refundableQuantity` are not in the documents).

Fields used (Customer Account API schema shipped with Hydrogen 2026.4):
`Order.fulfillmentStatus` (`OrderFulfillmentStatus`), `Order.lineItems { id productId quantity }`,
`Order.fulfillments { status (FulfillmentStatus) latestShipmentStatus (FulfillmentEventStatus)
fulfillmentLineItems { quantity lineItem { id } } }`. All three connections are paged to the
end; an error, a missing cursor or more than 20 pages fails closed as "could not verify"
(never as "not delivered").

**Local pickup is out of scope** for US-058: pickup orders cannot be rated. Supporting them
would need an owner decision on whether `PICKED_UP` counts as delivery.

Known limits of this predicate (they fail closed: the order cannot be rated):
- Delivery is only known when the carrier or the merchant records a `DELIVERED` shipment
  event. Shipments without carrier tracking need the merchant to mark them delivered in
  the Shopify admin.
- Local pickup orders and lines that are never shipped (e.g. digital items or units
  removed before shipping, if Shopify still counts them in `quantity`) block the order.
- A shipment status that later moves away from `DELIVERED` makes the order unratable
  again; ratings already saved stay visible.

**Reading is separate from authorizing.** The order page reads saved ratings for every
product of the order whatever its current line quantity or delivery state (e.g. after a
return), and shows them read-only. Only products whose line has a quantity, in an order
that passes the predicate, get a rating form or are accepted by the endpoint. Saved ratings
are hidden only when the order itself cannot be loaded (Shopify error or page limit); the
section then shows the verification error.

### Flow

| Step | Code |
| --- | --- |
| Order page loader returns `ratings` as a promise (the order renders first; `<Suspense>` shows "Checking…") | `routes/account.orders.$id.tsx` → `loadOrderRatings()` |
| Order lines, fulfillments and fulfillment items, every page (100 lines, 20 fulfillments, 100 items per page; more than 20 pages of any of them fails closed) | `lib/ratings/order-eligibility.server.ts`, `graphql/customer-account/CustomerOrderRatingQueries.ts` |
| Group lines by product; validate the submission | `lib/ratings/rating.ts` |
| Saved ratings read by exact handle | `lib/ratings/rating-store.server.ts` |
| Form: radio group per unrated product, then read-only stars | `components/account/OrderRatings.tsx`, `StarRating.tsx` |
| After a save: no reload of the order page. Its `shouldRevalidate` returns `false` only for POSTs to `/api/order-ratings` (201 and 409 alike), so the form shows the saved or existing value with its confirmation and other products keep unsaved choices; every other action, navigation and reload uses React Router's default | `routes/account.orders.$id.tsx` |
| Save: `POST /api/order-ratings` `{orderId, productId, rating}` (JSON) | `routes/api.order-ratings.tsx` → `submitRating()` (`lib/ratings/ratings.server.ts`) |

`POST /api/order-ratings` checks, in this order: method (405), same-origin (403
`cross_origin`), login (401), store configured (503 `ratings_unavailable`), JSON and payload
(400: `rating` must be a JSON integer 1–5, IDs must be Shopify GIDs), then loads the order
again from Shopify: not the customer's (404 `order_not_found`), product not in it (422),
not fully delivered (403 `not_delivered`), Shopify unavailable (503
`verification_unavailable`). Then it creates the record: 201 `{productId, rating}`, or 409
`already_rated` with the existing value, or 503 `save_failed`. Every response is
`Cache-Control: no-store`, `Vary: Cookie`; so is the order page (`headers` export).

**Same-origin check** (`lib/request-origin.server.ts`): when the browser sends
`Sec-Fetch-Site` (set by the browser, not by page scripts), only `same-origin` is accepted;
`same-site`, `cross-site` and `none` are rejected. If `Origin` is sent as well, its host must
be the host the worker sees; a foreign or opaque (`null`) `Origin` next to `same-origin` is
treated as forged and rejected (a browser reporting `same-origin` always sends its own
origin). The scheme is not compared in that case: a real scheme difference is a different
origin, which the browser would not report as `same-origin`. Without `Sec-Fetch-Site` (older
browsers) the `Origin` header must equal the request's own origin exactly. With neither
header the request is rejected, so only non-browser clients are affected. No proxy headers
(`X-Forwarded-*`) are trusted and no CORS is granted. `Sec-Fetch-Site` is checked first because the worker
can see a different URL than the browser: behind the Hydrogen dev tunnel (and any proxy that
terminates TLS) the worker sees `http://…` while the page's `Origin` is `https://…`, and an
`Origin`-only comparison rejected genuine submissions (found in the first real browser test).

### Storage: private metaobjects

Ratings are `product_rating` metaobjects written through the **Admin GraphQL API**
(`ADMIN_API_VERSION` `2026-04`) by a server-only adapter, `ShopifyRatingStore`. Credentials
and tokens never reach the browser and are not logged. Tokens come from
`lib/ratings/admin-token.server.ts`: either a static legacy token, or a client credentials
exchange (`POST https://<shop>.myshopify.com/admin/oauth/access_token`, form-encoded
`grant_type=client_credentials`, `client_id`, `client_secret`) whose 24-hour token is cached
per worker instance and renewed one minute before expiry; a 401 from the Admin API drops
the cached token.

| Field key | Type | Value |
| --- | --- | --- |
| `customer_id` | Single line text | Customer GID from the Customer Account API |
| `order_id` | Single line text | Order GID |
| `product_id` | Single line text | Product GID |
| `rating` | Integer (min 1, max 5) | Stars |

Nothing else is stored (no names, emails, prices or addresses). Shopify keeps its own
creation and update times for each entry.

**Uniqueness and immutability: UNRESOLVED until verified on staging.**

The handle is `rating-` + SHA-256 of `customerId|orderId|productId`. The adapter never calls
`metaobjectUpsert` or `metaobjectUpdate`, so it never overwrites a record itself. Whether
Shopify keeps **one** record per handle is the open question:

| Fact | Source |
| --- | --- |
| Handles are "unique identifiers within a metaobject type" | Admin API reference, `metaobjectByHandle` and `metaobjectUpsert` pages (read for 2026-07) |
| `metaobjectCreate` "generates a unique handle automatically if you don't provide one"; `MetaobjectCreateInput.handle` is "auto-generated when omitted" | 2026-04 reference (the pinned version) |
| What `metaobjectCreate` does with an **explicitly supplied** handle that already exists (an error, and which code, or a different handle) | **Not documented** for 2026-04. `MetaobjectUserErrorCode.TAKEN` ("The input value is already taken") exists, but no page ties it to handles. Product-handle behaviour (`productCreate`) is not evidence for metaobjects. |
| Concurrency or idempotency of `metaobjectCreate` | Not documented |

What the adapter does with each answer (`rating-store.server.ts`):
- record returned **with the requested handle**: saved (201);
- **no record** (any `userErrors`, e.g. `TAKEN`, or none): it reads the exact handle; an
  existing record is reported unchanged (409 `already_rated`), otherwise the save failed
  (503);
- record returned **with another handle**: Shopify stored a second record. The adapter logs
  `uniqueness violation`, tries to delete that record and reports the one under the exact
  handle. **This compensation is not a guarantee**: the delete can fail, or the worker can
  stop before it runs, leaving two records (reads still show only the exact-handle one).

Uniqueness therefore holds **only if** Shopify atomically rejects a create whose explicit
handle exists, including under concurrency. The service does not read before creating, so
every retry and concurrent submission really reaches `metaobjectCreate`. Staging checks A1
and A2 below decide this. **If Shopify stores the duplicate under another handle, this
storage does not meet the requirement.** The smallest alternative to evaluate (it needs
approval) is `metafieldsSet` with `compareDigest`, which Shopify documents as an atomic
compare-and-set (although "create only if absent" with a `null` digest is not stated
explicitly), on an owner the app is allowed to write. That changes scopes and storage, so it
is not implemented.

Reads use `metaobjectByHandle` with the exact handle and check that the stored IDs match the
key.

### Shopify setup (manual, by a store admin)

Nothing is created automatically.

1. **Metaobject definition:** Settings → Custom data → Metaobjects → Add definition.
   - Name `Product rating`, type (API handle) **`product_rating`**.
   - Fields as in the table above, with exactly those keys; on `rating` set the validations
     minimum 1 and maximum 5. Make all fields required.
   - Two separate access settings:
     - **Admin API access: `PUBLIC_READ_WRITE`** ("merchant and other apps can read and
       write"). Required: with `MERCHANT_READ_WRITE` or `MERCHANT_READ`, Shopify gives other
       apps no access, so the ratings app could neither save nor read entries. This only
       concerns authenticated Admin API apps installed on the store, not shoppers.
     - **Storefronts access: off** (`NONE`). This is the public Storefront API; it must stay
       off so rating records are never readable from the storefront.
   - Turn off *Active-draft status* (publishable), *Translations* and *Web pages* (online
     store); a rating has no draft state, nothing to translate and no public page.
   - To check the result without the admin UI, an app with `read_metaobject_definitions`
     can query `metaobjectDefinitionByType(type: "product_rating") { access { admin
     storefront } fieldDefinitions { key required type { name } validations { name value } } }`.
     The ratings code itself does not need that scope.
2. **App with Admin API access.** Scopes: **`read_metaobjects`, `write_metaobjects`** only
   (no product, order or customer scopes). Two options:
   - **Dev Dashboard app (new apps since 2026-01-01).** Shopify no longer lets admins create
     new custom apps in the store admin. Create the app in the Dev Dashboard, select the two
     scopes on the app version, release it and install it on the store. The client
     credentials grant only works when **the app and the store belong to the same Shopify
     organization** (a dev store must be created from the Dev Dashboard to be in it). Copy
     the client ID and client secret.
   - **Existing legacy custom app** (created in the admin before 2026-01-01): give it the
     two scopes and use its Admin API access token.
3. **Environment** (Oxygen: Hydrogen storefront → Storefront settings → Environments and
   variables, marked secret, for staging and production; local `.env` if needed). Set
   `PRIVATE_ADMIN_API_CLIENT_ID` and `PRIVATE_ADMIN_API_CLIENT_SECRET` (Dev Dashboard app),
   **or** `PRIVATE_ADMIN_API_TOKEN` (legacy app; it wins if both are set).
   `PUBLIC_STORE_DOMAIN` must be the `*.myshopify.com` domain. Without credentials, the order
   page shows "Ratings are not available at the moment." and the endpoint answers 503.
4. **Credential lifecycle:** keep secrets only in Oxygen secrets and local `.env`
   (git-ignored). Rotate the Dev Dashboard client secret there (or the legacy token by
   reinstalling the app), update the Oxygen variables and redeploy; exchanged tokens expire
   within 24 hours on their own. Uninstall the app to revoke access. Never paste secrets
   into issues, PRs, logs or docs.
   **If the store is not in the same organization as a Dev Dashboard app**, the client
   credentials grant is not available; that would need an OAuth install flow, which this
   story does not implement.

### Staging verification

Automated tests use fakes for both Shopify APIs (see [testing.md](testing.md)). They do
**not** show how Shopify handles handle conflicts, nor a real buyer flow. Nothing below runs
automatically; each step writes to the shop only when someone authorized for the staging
store chooses to run it.

**Verification status (2026-11-20).**

| Item | Status |
| --- | --- |
| Store setup | `product_rating` definition and a Dev Dashboard app (`read_metaobjects`, `write_metaobjects`, plus `read_metaobject_definitions` for the preflight) configured by the project owner; a read-only preflight confirmed the field keys and types, the 1–5 validation, Admin access `PUBLIC_READ_WRITE` and Storefront access `NONE` |
| Oxygen environment | The missing Admin API variables were added to the branch's Oxygen environment by the project owner |
| Buyer flow (B1, B3) | Confirmed manually by the project owner, signed in as a test customer, on the local tunnel and on the Hydrogen branch deployment: rating controls on a delivered order, successful save, rating still shown read-only after reload |
| Found and fixed during that test | Admin API calls failed in the Workers runtime ("Illegal invocation"); genuine posts were rejected as cross-origin behind the TLS-terminating dev tunnel |
| Not manually verified | Undelivered and split-delivery blocking (B2), several units/variants, a later order of the same product, other customers and anonymous requests (B5, B6), privacy checks (B7). These are covered by automated tests with fakes only |
| Storage uniqueness and concurrency (A, B4) | **Pending.** Not run; requires separate authorization of the store and its test writes |
| Signed-in Playwright coverage | Still blocked; see [testing.md](testing.md) |
| Post-save reload (PR #172 review) | The order page re-ran its loader after a 201 save (not after a 409) and dropped the confirmation; fixed with the targeted `shouldRevalidate` above and covered by `tests/components/account/OrderRatingsRevalidation.test.tsx` |

**A. Storage uniqueness (acceptance blocker).** From a machine with the staging credentials,
set these in the shell (never in committed files), then run the opt-in suite:

```bash
# PowerShell: $env:NAME = "value"
export PUBLIC_STORE_DOMAIN=<staging-shop>.myshopify.com
export PRIVATE_ADMIN_API_CLIENT_ID=<client id>        # or PRIVATE_ADMIN_API_TOKEN=<token>
export PRIVATE_ADMIN_API_CLIENT_SECRET=<client secret>
export RATINGS_STAGING_CONFIRM_WRITES=<staging-shop>.myshopify.com   # explicit authorization
npm run test:staging:ratings
```

`tests/staging/rating-storage.staging.ts` only writes `product_rating` entries with synthetic
IDs (`gid://shopify/Customer/0`, `gid://shopify/Order/0`, and product IDs unique to the run),
deletes only that run's entries at the end (never another run's probes) and prints Shopify's
raw answers for those synthetic records. A create that fails with a network, HTTP or GraphQL
error makes the run **inconclusive** (it fails rather than passing on partial evidence). The
read-only inspect mode prints counts only, never the records' customer or order IDs. Without
`RATINGS_STAGING_CONFIRM_WRITES` equal to the domain, the write checks are skipped. A passing
run is an observation of Shopify's behaviour on that store and API version on that day, not a
documented guarantee.
1. **Direct explicit-handle collision:** two raw `metaobjectCreate` calls with the same handle
   (values 1, then 5). Passes only if the second is rejected (no record, with `userErrors`)
   and exactly one entry, with value 1, exists for that probe.
2. **Concurrent submissions:** five concurrent `createRating` calls through the production
   adapter for one key,
3. **with different values** (1 to 5). Passes only if exactly one call reports `created`,
   every call reports that same value and the adapter never logged a `uniqueness violation`.
4. **Final persistent state:** after a pause, a full listing finds exactly one entry for the
   key, under the exact handle, with the winning value; a later retry with another value
   leaves it unchanged.

If A1 or A2 fails, uniqueness is **not** met: keep ratings off in production (leave the
credentials unset) and decide on the alternative above.

**B. Buyer flow (manual).**
1. **Test order:** as a test customer, order two products (test payment gateway in a
   development store). Create one fulfillment per product; mark the first delivered
   (*Mark as delivered* or a carrier event); leave the second in transit.
2. **Not delivered:** the order page says it can be rated once the whole order is
   delivered; no stars.
3. **Delivered buyer:** mark the second delivered and reload: one star group per product.
   Rate the first product with the keyboard only (Tab, arrows, Enter): saved message and
   read-only stars. Reload: still read-only, no control to change it.
4. **Endpoint concurrency on a real rating:** on the same order page, for the **second,
   still unrated** product, run in the browser console (the order GID is the base64-decoded
   URL segment; the product GID is in the admin):

   ```js
   const orderId = 'gid://shopify/Order/<id>', productId = 'gid://shopify/Product/<id>';
   const results = await Promise.all([1, 2, 3, 4, 5].map((rating) =>
     fetch('/api/order-ratings', {method: 'POST', headers: {'Content-Type': 'application/json'},
       body: JSON.stringify({orderId, productId, rating})})
       .then(async (r) => [r.status, await r.json()])));
   console.table(results);
   ```

   Expect one 201 and four 409, all with the same `rating`. Then count the records,
   read-only: with the credentials above, **without** `RATINGS_STAGING_CONFIRM_WRITES`, set
   `RATINGS_STAGING_INSPECT='<customer gid>|<order gid>|<product gid>'` and run
   `npm run test:staging:ratings`: exactly one record, under the exact handle. Running the
   console snippet again gives five 409 with the same value.
5. **Non-buyer:** signed in as another customer, POST the first customer's `orderId`: 404.
   Your own undelivered order: 403 `not_delivered`.
6. **Anonymous:** signed out, the POST returns 401; `/account/orders/...` redirects to login.
7. **Privacy:** the Storefront API cannot read `product_rating` (Storefronts access off);
   page and API responses carry `Cache-Control: no-store`.

## Rating comments and product reviews (US-059, US-060)

A shopper who has rated a product of a delivered order can write a comment about it on the
order page (US-059). The comment is saved as a **draft** and appears on the product page only
after the team publishes it in the Shopify admin. The product page shows the average and the
number of **all** verified ratings, plus the published comments (US-060).

### Decisions (2026-11-20)

- **Who can comment:** only the signed-in customer, on their own rating. The endpoint loads
  the order again with the customer's session (ownership), checks that the product is in it
  and that a rating is saved for that customer, order and product. Delivery is not checked
  again: a saved rating already required it.
- **One comment per rating, editable.** Unlike the stars, the comment can be changed. Every
  save, new or edited, goes back to review (draft), so an edited comment is hidden from the
  product page until it is published again.
- **Validation:** after trimming, normalising line breaks and removing control characters,
  the comment must not be empty and must have at most **1000 characters** (Unicode code
  points, so an emoji counts as one). The client checks the same rule
  (`lib/ratings/comment.ts`) so the shopper gets the message at once; the server decides.
- **Review:** Shopify's *active/draft status* on the `product_review_comment` definition.
  Draft = in review, active = published. The team publishes or hides comments in the Shopify
  admin (Content → Metaobjects). There is no moderation screen in the app (US-062).
- **Product page:** average (one decimal) and count of every verified rating of the product,
  with or without a comment. Comments: only published ones, ten at a time with sort and star
  filter ([US-061](#sort-and-filter-reviews-us-061)), each with its stars, text, "Verified
  buyer" and its date. No names, customer
  or order IDs are shown or sent to the browser. Without ratings, the page invites the first
  review and links to `/account/orders`.

### Flow

| Step | Code |
| --- | --- |
| Order page: saved comment and status per rated product (read with the ratings) | `routes/account.orders.$id.tsx` → `loadOrderRatings()` → `CommentStore.findComments()` |
| Comment form (add / edit, counter, review state) | `components/account/RatingComment.tsx`, inside `OrderRatings.tsx` |
| Save: `POST /api/rating-comments` `{orderId, productId, comment}` (JSON) | `routes/api.rating-comments.tsx` → `submitComment()` (`lib/ratings/ratings.server.ts`) |
| Product page: reviews as a deferred promise (the page renders first) | `routes/products.$handle.tsx` → `loadProductReviews()` (`lib/ratings/product-reviews.server.ts`) |
| Average | `listProductRatingValues()` (`rating-store.server.ts`), `summarizeRatings()` (`reviews.ts`) |
| Published comments | `CommentStore.listPublished()` (`comment-store.server.ts`) |
| Reviews section | `components/product/ProductReviews.tsx` (reuses `StarRatingValue`), `ReviewList.tsx` (US-061) |

`POST /api/rating-comments` checks, in this order: method (405, `Allow: POST`), same-origin
(403 `cross_origin`, same rule as ratings), login (401), Admin configured (503
`ratings_unavailable`), JSON and payload (400 `invalid_json`, `invalid_payload`,
`invalid_order`, `invalid_product`, `empty_comment`, `comment_too_long`), then the order:
not the customer's (404 `order_not_found`), product not in it (422), Shopify unavailable
(503 `verification_unavailable`), no saved rating (409 `not_rated`). Then it upserts the
comment as a draft: 200 `{productId, comment: {text, status: 'in_review'}}`, or 503
`save_failed`. Every response is `Cache-Control: no-store`. The order page does not reload
its data after a comment is saved (`shouldRevalidate`), as for ratings.

The product page loader reads reviews through `context.withCache` (the worker cache, added
in `app/lib/context.ts`) with `max-age=60, stale-while-revalidate=240`: a published comment
or a new rating appears within about a minute (up to five while stale). Only complete
results are cached; errors are not. On mock.shop or without Admin credentials the section
says reviews are not available.

### Storage

**Comments** are `product_review_comment` metaobjects written with `metaobjectUpsert` under
the handle `comment-` + the same SHA-256 as the rating (`commentHandle()` in `rating.ts`),
so there is at most one comment per rating. Every upsert sends
`capabilities.publishable.status: DRAFT`; the adapter refuses a save that Shopify reports as
published. Reads by exact handle check that the stored IDs match the key.

| Field key | Type | Value |
| --- | --- | --- |
| `customer_id` | Single line text | Customer GID |
| `order_id` | Single line text | Order GID |
| `product_id` | Single line text | Product GID (**filterable**) |
| `rating` | Integer (min 1, max 5) | Copy of the stars (ratings never change, so the copy cannot go stale) |
| `comment` | Multi-line text (max 1000 characters) | The comment |

**Public listings** use `metaobjects(type:, query: "fields.product_id:\"<gid>\"")`. This
filter only works on fields marked **filterable** in the definition (Admin API, since
2025-10), so `product_id` must be filterable on both `product_rating` and
`product_review_comment`. The ratings listing selects only `product_id` and `rating`
(aliased `field(key:)`), never customer or order IDs. More than 20 pages of 250 ratings fail
closed (the section shows an error) rather than show an average of part of the ratings.
Comments are read by last edit (`sortKey: "updated_at"`, at most 4 pages of 250, so the 1000
most recently edited) and filtered to published ones and sorted by review date in code.

### Shopify setup for comments and reviews (manual, by a store admin)

In addition to the [ratings setup](#shopify-setup-manual-by-a-store-admin):

1. **`product_rating`:** edit the definition and mark `product_id` as **filterable** in the
   admin (the `adminFilterable` capability). Without it the product page shows "We couldn't
   load the reviews right now".
2. **New definition `product_review_comment`** (Settings → Custom data → Metaobjects):
   - name `Product review comment`, type **`product_review_comment`**, the fields in the
     table above with exactly those keys, all required; `rating` min 1 max 5; `comment`
     maximum 1000 characters; `product_id` **filterable**;
   - **Active-draft status on** (this is the review state);
   - Admin API access `PUBLIC_READ_WRITE`, **Storefronts access off** (`NONE`): the record
     holds the customer ID;
   - translations and web pages off.
3. The app keeps the scopes `read_metaobjects` and `write_metaobjects`; nothing else.
4. **Reviewing:** Content → Metaobjects → Product review comment. Set an entry to *Active*
   to publish it, back to *Draft* to hide it. A customer edit sets it to draft again.

### Staging verification for comments and reviews (manual)

1. Do the setup above.
2. Signed in, on a delivered order with a saved rating: add a comment. The page shows it with
   "In review"; after a reload it is still there. An empty or 1001-character comment shows a
   message and is not saved.
3. The product page still shows no comment. In the admin, set the entry to Active; within a
   minute or so the product page shows it with the stars, "Verified buyer" and the date, and
   the average and count include every rating of the product.
4. Edit the comment on the order page: it shows "In review" again and disappears from the
   product page (after the cache expires) until it is published again.
5. A product without ratings shows the invitation and the link to the orders page.

## Sort and filter reviews (US-061)

On the product page a shopper sorts the written reviews by newest (default), highest or
lowest rating, shows only one star rating, and loads ten more at a time.

| URL parameter | Values | Default (left out of the URL) |
| --- | --- | --- |
| `review_sort` | `highest`, `lowest` | `newest` |
| `review_rating` | `1` to `5` | every rating |
| `review_page` | `N`: the first N x 10 reviews | `1` |

- **Where it runs:** on the server, in the product loader. `loadProductReviews()` caches
  **all** published comments of a product in one entry (key `product-reviews-v2`, same 60 s
  rules as before) and `listReviews()` (`lib/ratings/review-listing.ts`) sorts, filters and
  cuts them per request. A link therefore renders the same list for everybody, also without
  JavaScript, and a choice never reads Shopify again.
- **Unknown values** are ignored, each on its own. A page past the end shows the whole list.
- **Order:** by date, newest first; equal dates by record ID. Highest and lowest keep that
  order between equal ratings. The record ID is used on the server only.
- **Date:** the comment's `submitted_at` field when it is present and valid, otherwise
  Shopify's `updatedAt`. The field is optional and the storefront never writes it: real
  comments keep the date of their last edit. Only the
  [demo reviews](demo-reviews.md), seeded on 16 December 2026, use it.
- **Average and total** always cover every rating. The **counts per star** and "Showing X of
  Y" cover written reviews only: a rating without a comment has nothing to list.
- **History:** each choice is a history entry, so Back undoes it; none scrolls the page.
  `useSelectedOptionsInUrl()` (`lib/variant-url.ts`) replaces Hydrogen's hook for this: that one
  empties `history.state`, so Back to a product page always scrolled to the top.
  Changing the sort or the filter goes back to the first ten.
- **Variants:** choosing a colour, material or size keeps all three parameters
  (`withReviewParams()`), because reviews belong to the product. The loader does not pass
  them to Shopify as product options.
- **Labels:** a record whose customer or order ID starts with `demo-customer-` or
  `demo-order-` shows "Example review" instead of "Verified buyer". This is decided on the
  server (`isDemoRecord()` in `review-model.ts`); no ID is sent to the browser.

**Accessibility:** the star filter is a labelled group of links (`aria-current` marks the
choice) and the sort is a native select, all at least 44px. A status region announces the
result count and the order. Focus stays on the control used; "Show more" moves it to the first
new review and "Clear filter" to "All". While a choice loads, the old list stays, marked
`aria-busy`; its fade is off with reduced motion.

**Manual checks** (after a deployment, on a product with more than ten written reviews):
sort each way; filter by a rating with and without reviews; show more with the keyboard;
copy the URL to a private window; use Back; change the variant; repeat on a phone and with a
screen reader in EN, PT and FR.

## Testing

See [testing.md](testing.md). In short:
- `tests/unit`: Vitest in node, for `app/lib` and API route loaders/actions.
- `tests/components`: Vitest in jsdom with Testing Library.
- `tests/e2e`: Playwright on desktop Chromium against `npm run preview`.
- CI (`.github/workflows/test.yml`): the `test` job runs lint, typecheck and
  `npm run test:coverage` (unit/component tests with coverage thresholds); the `e2e` job runs
  against mock.shop.

## Generated types

- `npm run codegen` runs `shopify hydrogen codegen` (Storefront →
  `storefrontapi.generated.d.ts`, Customer Account → `customer-accountapi.generated.d.ts`) and
  `react-router typegen` (route `+types`). `dev` and `build` run codegen too.
- Query result types are named after the operation (`query Header` → `HeaderQuery`), and
  fragments likewise (`JewelietteProductCardFragment`).
- Never edit the generated files. Commit them after running codegen.

## Where do I change X?

| Task | Where |
| --- | --- |
| Add a page/route | New file in `app/routes/` (flat-routes naming). Add `meta`, a `loader` with a `#graphql` document, and the component. Run `npm run codegen` and add an E2E check if it is a shopper flow. |
| Add a JSON endpoint | `app/routes/api.<name>.tsx` with `loader`/`action` returning `data(...)`. Put the logic in `app/lib/`. Add a unit test in `tests/unit/`. |
| Add a product attribute to cards | Add the field to `JEWELIETTE_PRODUCT_CARD_FRAGMENT` and `CatalogProduct` (`app/lib/jeweliette-catalog.ts`), then run codegen. Product page-only fields go in `PRODUCT_FRAGMENT` in `products.$handle.tsx`. |
| Add a product trait for recommendations | `JEWELIETTE_RECOMMENDATION_PRODUCT_FRAGMENT`, `recommendation/types.ts`, `traits.ts`, `weights.ts`, `signals.ts`, plus tests. |
| Add a catalog filter | Shopify admin (Search & Discovery filters). If it needs a new filter key, extend `allowedKeys` in `readCatalogFilters()` (`app/lib/search.ts`). UI changes go in `CatalogFilters.tsx`. Values backed by metaobjects with a colour or image (e.g. the Color category metafield) show Shopify's `swatch` beside the label. |
| Gem / colour swatch pictures | Shopify only: the `swatch` field of each `Gem option` entry (Personalize dialog) and the image of the option value's `shopify--color-pattern` entry (variant swatches and filters). |
| Change the review sort, filter or page size | `REVIEW_SORTS`, `REVIEWS_PER_PAGE` and `listReviews()` in `app/lib/ratings/review-listing.ts`; UI in `components/product/ReviewList.tsx`. See [Sort and filter reviews](#sort-and-filter-reviews-us-061). |
| Add a sort option | `CATALOG_SORT_OPTIONS` in `app/lib/catalog-sort.ts` (collection and Trending toolbars; Trending excludes options outside `TRENDING_SORTS` in `app/lib/trending.ts`). |
| Change the Trending selection | Shopify admin only: the `trending` collection's products and sort order. Page and states: `app/routes/trending.tsx`, rules in `app/lib/trending.ts`. See [Trending page](#trending-page-us-076). |
| Change the home hero, slideshow, story banner or landing browsing | `app/routes/_index.tsx` loads the four products with `topSellingProducts: products(first: 4, sortKey: BEST_SELLING)` and composes the hero, story banner, featured showcase and collections rail; slideshow UI/autoplay/swipe/pause in `components/product/ProductSlideshow.tsx`; card styles in `components/product/ProductItem.tsx`; horizontal rails in `components/shared/ScrollRail.tsx`; pointer enhancement in `components/home/HeroEnhancer.tsx`; motion CSS in `app/styles/tailwind.css`. See [home-hero.md](home-hero.md). |
| Change the 3D product viewer | Model choice in `pick3dModel()` (`app/lib/model3d.ts`: the first `Model3d` media with a GLB source); media query in `PRODUCT_FRAGMENT` (`products.$handle.tsx`); viewer `components/product/Product3dViewer.tsx` (`@google/model-viewer`, imported on demand; `disableWheelZoom` in the page so touch pinch still zooms; selected metal colour applied to the model material); colour mapping in `lib/model3d-color.ts`; the 3D tile, unsupported-colour notice, rail entry and fallback to the photos in `components/product/ProductMediaGallery.tsx`. |
| Change the product image reveal gate | Readiness starts at the lead image in `components/product/ProductMediaGallery.tsx` (`onLeadReady`); the skeleton and reveal are `components/product/ProductMediaGate.tsx` and `ProductPageSkeleton.tsx`; `routes/products.$handle.tsx` tracks readiness per product. |
| Change the product gallery layout, rail or zoom | Rules in `app/lib/product-page/media.ts` (order, cells, rail progress, CDN renditions) and `zoom.ts`; UI `components/product/ProductMediaGallery.tsx` and `ProductZoomViewer.tsx`; parallax CSS in `app/styles/tailwind.css`. See [product-page.md](product-page.md). |
| Change material thumbnails or option selectors | Detection in `app/lib/product-page/option-kind.ts`, thumbnail order in `material-thumb.ts`; UI `components/product/ProductOptionSelector.tsx`. |
| Change the compact purchase bar | `components/product/CompactPurchaseBar.tsx` (shown by an IntersectionObserver on the Add to bag button; forwards its click to it). |
| Change the try-on gate or overlay | `app/lib/try-on/catalog.ts` (supported categories, the variant's `custom.try_on_overlay` PNG, `custom.try_on_size_cm`); variant/product loading in `app/lib/variants.server.ts`; geometry in `app/lib/try-on/anchors.ts`; MediaPipe assets in `app/lib/try-on/assets.ts` (the model lives in `app/assets/models/`). |
| Change which product options show on the product page | `isVisibleProductOption()` in `app/lib/options.ts`, used by `ProductForm.tsx` (each option is drawn by `ProductOptionSelector.tsx` on the page; `ProductOptionPicker.tsx` draws the colour choice in the Personalize dialog and combined listings): colour and material options always show, even with one value such as Gold; other options show only with two or more values. |
| Change product customization options | Metafield definitions in the Shopify admin (see [Product customization](#product-customization)); rules in `app/lib/customization.ts`; cart check in `app/lib/customization.server.ts`; UI in `components/product/ProductCustomization.tsx`, `ProductForm.tsx` and `cart/CartLineItem.tsx`. |
| Change order ratings | Rules in `app/lib/ratings/` (`delivery.ts`, `rating.ts`), Shopify access in `order-eligibility.server.ts` and `rating-store.server.ts`, endpoint `routes/api.order-ratings.tsx`, UI `components/account/OrderRatings.tsx`. See [Order ratings](#order-ratings-us-058). |
| Change rating comments or product reviews | Rules in `app/lib/ratings/comment.ts` (length, normalisation) and `reviews.ts` (average); storage in `comment-store.server.ts`; product page data in `product-reviews.server.ts`; endpoint `routes/api.rating-comments.tsx`; UI `components/account/RatingComment.tsx` and `components/product/ProductReviews.tsx`. See [Rating comments and product reviews](#rating-comments-and-product-reviews-us-059-us-060). |
| Change product care instructions | Content and approval: the Shopify admin (Care profile metaobjects, the product's Care profile metafield). Rules in `app/lib/care/care.ts`, fallback lookup in `care.server.ts`, UI `components/product/CareInstructions.tsx`, new profiles in `content/care/` + `npm run care:sync`. See [care.md](care.md). |
| Add a customer preference | `PreferenceProfile` (`profile/types.ts`), `profile/preferences.ts` (normalise/parse), `PreferencesForm.tsx`, tests. |
| Change the blog or article pages | Routes `blogs.*.tsx`; cards and byline in `components/blog/`; SEO tags in `contentMeta()` (`lib/blog/content.ts`); allowed article HTML in `lib/safe-html.ts`; layout and ratio classes in `components/shared/SafeHtml.tsx`. See [blog.md](blog.md). |
| Add or edit a Journal article or its images | `content/blog/journal/<handle>.json` (rules in `lib/blog/drafts.ts`, checked by `blog-drafts.test.ts`), `npm run blog:checklist`, then `npm run blog:sync` / `npm run blog:images` (dry runs) and, with approval, `-- --write`. See [blog.md](blog.md#order-of-operations). |
| Add a UI string / translation | Add the key to `app/lib/messages/en.ts`, `pt.ts` and `fr.ts` and use `useTranslation()` (or `translatorFor` / `translatorFromMatches`). See [i18n.md](i18n.md#adding-a-string). |
| Add a language | Add `app/lib/messages/<code>.ts`, register it in `MESSAGES` and add an entry to `LOCALES` (`app/lib/i18n.ts`), then publish the language in the Shopify admin. See [i18n.md](i18n.md#adding-a-language). |
| Change the language selector | `app/components/layout/LanguageSelector.tsx` (dropdown + flags; one component for header and mobile menu). Language list, short codes and flag keys come from `LOCALES` in `app/lib/i18n.ts`. See [i18n.md](i18n.md#language-selector). |
| Change a theme color/font/breakpoint | `@theme` in `app/styles/tailwind.css`. |
| Change header/footer navigation | Shopify admin menus `main-menu` / `footer`. The code fallback is `fallbackHeaderMenu()` in `Header.tsx` (footer: `fallbackFooterMenu()` in `Footer.tsx`). Layout is in `components/layout/`. Menu URLs become app paths in `toMenuPath()` (`app/lib/menu.ts`). |
| Add a test | Unit: `tests/unit/<module>.test.ts`. Component: `tests/components/<group>/<Component>.test.tsx`. E2E: `tests/e2e/<flow>.spec.ts`. See [testing.md](testing.md). |
| Add an environment variable | `.env.example` (no real secrets), `env.d.ts` if it needs typing (`interface Env`, as for `PRIVATE_ADMIN_API_TOKEN`), and the Oxygen environment. |
| Change the chatbot | Which source answers: `app/lib/chat/intent.ts`; policy excerpts: `store-info.ts`; message to the team and promised reply time: `app/lib/support/message.ts`, `routes/api.support-messages.tsx`; stopwords: `question.ts`; ranking and answer validation: `answer.ts`; retrieval: `retrieval.server.ts`; Gemini prompt/config/API: `prompt.ts`, `llm.server.ts`; endpoint: `routes/api.chat.tsx`; UI: `components/chat/`; strings: `chat.*`, `support.*`. Env: `CHAT_LLM_PROVIDER`, `CHAT_LLM_API_KEY`, `CHAT_LLM_MODEL`. See [chatbot.md](chatbot.md). |
| Change the store feedback form | Rules, limits and cooldown: `app/lib/feedback/feedback.ts`; saved fields: `feedback-store.server.ts` (and the `store_feedback` definition in the admin); action and page: `routes/feedback.tsx`; UI: `components/feedback/`; footer link: `Footer.tsx`; strings: `feedback.*`. See [feedback.md](feedback.md). |

## Known issues

Found while writing this document. None is fixed here; the owner story is given where one
has been decided.

| # | Issue | Evidence | Owner |
| --- | --- | --- | --- |
| 1 | `HEADER_QUERY` and `FOOTER_QUERY` are defined twice. The copies in `app/lib/fragments.ts` are not imported anywhere; `root.tsx` uses its own. | `grep HEADER_QUERY app` | Proposed cleanup |
| 2 | Components never imported by any file in `app/`: `AddToCartButton`, `ProductImage`, `SearchOverlay`. `AddToCartButton` still has a component test. (`MockShopNotice` was removed because it held untranslated text that the `react/jsx-no-literals` lint rule rejects; `SearchOverlay` was translated instead and is kept for later use.) | grep of import paths | Proposed cleanup |
| 3 | ~~`language: 'EN'` is hardcoded in 8 calls across 7 files: `lib/products.server.ts`, `lib/recommendation/catalog.server.ts`, `routes/_index.tsx`, `collections.$handle.tsx`, `collections.all.tsx`, `collections._index.tsx`, `products.$handle.tsx` (×2). (The first count of 7 missed `_index.tsx`.)~~ Resolved in US-046; guarded by `tests/unit/locale-propagation.test.ts`. | `grep "language: 'EN'"` | US-046 |
| 4 | ~~`getLocaleFromRequest` only maps subdomains to ES/FR/DE/JA; PT is not supported; `<html lang="en">` is hardcoded.~~ Resolved in US-046 (EN/PT/FR from cookie or Accept-Language, `<html lang>` from the locale). | `app/lib/i18n.ts`, `app/root.tsx` | US-046 |
| 5 | ~~UI strings are hardcoded English, including in `app/lib/`.~~ Resolved in US-047: every interface string goes through the dictionaries; recommendation reasons are codes; preference labels moved out of `app/lib`. Intentional exceptions are listed in [i18n.md](i18n.md#what-is-not-translated-in-code). | source | US-047 |
| 6 | ~~Dates use fixed locales; prices always formatted as en-US (Hydrogen `<Money>` without a `ShopifyProvider`).~~ Resolved in US-047: `formatDate()` and the shared `Money` use the active locale. | `blogs.*.tsx`, `account.orders.*`, `components/shared/Money.tsx` | US-047 |
| 7 | The root font size is 14px, so inputs styled `text-base` render at 14px. iOS Safari zooms on focus for inputs below 16px; this zoom was not tested on a device (**unverified**). | `app/styles/tailwind.css` | US-048 (another team member) |
| 8 | Touch targets below 44px. Header favorites and fitting-room links are `h-10 w-10`. Because spacing is `rem`-based and the root is 14px, the codebase-wide `size-11`/`min-h-11` targets compute to 38.5px, and `h-10` to 35px (calculated from the CSS, not measured in a browser). | `components/layout/Header.tsx`, `app/styles/tailwind.css` | US-048 (another team member). The new language selector uses explicit 44px targets (US-046). |
| 9 | Playwright has only a desktop Chromium project. Phone-sized viewports are set per test in `footer.spec.ts` (375px), `header.spec.ts` and `language.spec.ts` (US-046), `language-layout.spec.ts` (US-047), `blog.spec.ts`, `care.spec.ts` and `trending.spec.ts` (375px), and per `describe` block in `fitting-room.spec.ts` and `try-on.spec.ts`. Cart, account and other flows are not tested on a phone-sized screen. | `playwright.config.ts`, `tests/e2e/` | US-048 (another team member) |
| 10 | ~~The fitting room's virtual try-on panel is still a placeholder.~~ Resolved in US-017/US-021: the panel is a look builder; the selected pieces open one camera/QR session, the desktop QR carries their variant ids, and pieces without a model are marked "No 3D" (`app/lib/try-on/`, `app/components/try-on/`, `components/fitting-room/`). | `app/lib/try-on/`, `components/fitting-room/` | US-021 |
| 11 | `api.profile.tsx`, `api.profile.preferences.tsx` and `api.profile.preferences.export.tsx` redefine `NO_STORE`, identical to the one exported by `lib/profile/operation.server.ts`. | source | Proposed cleanup |
| 12 | Comments in `app/lib/context.ts` and `react-router.config.ts` mention React Router 7.9.x; the installed version is 7.16.0. | source, `package.json` | Proposed cleanup |
| 13 | CI (`test.yml`) has no separate `npm run build` step; the E2E job builds the app through `npm run preview` (`shopify hydrogen preview --build`, without `--codegen`). The Oxygen workflow deploys on every push to any branch. | `.github/workflows/` | Information |
| 14 | ~~`PUBLIC_CHECKOUT_DOMAIN` is read by `root.tsx` and `entry.server.tsx` but is not listed in `.env.example`.~~ Resolved: `.env.example` lists it. | `.env.example` | — |
| 15 | The home loader finds the `home-content` menu items by title ("Hero", "Featured", "Story"). Menu titles are translatable content, so translating them in Shopify would hide those home sections in other languages. | `app/routes/_index.tsx` (`findCollection`) | Proposed follow-up (match by tags); documented in i18n.md |
| 16 | ~~`FooterMenu` calls `open('search')` but does not get `open` from `useAside()`, so it resolves to the browser's `window.open`. The fallback footer menu was also never shown (the footer rendered no menu at all without a Shopify `footer` menu).~~ Resolved: `FooterMenu` takes `open` from `useAside()` and the fallback menu shows when Shopify returns no footer menu or the query fails; covered by `PageLayout.test.tsx`. | `components/layout/Footer.tsx` | Fixed |
| 17 | ~~The fallback header menu maps **Trending** to `/` (the home page).~~ Resolved in US-076: it links to `/trending`, and `/collections/trending` redirects there. A Shopify `main-menu` item must still link to `/trending` or the `trending` collection (admin setting). | `fallbackHeaderMenu` in `components/layout/Header.tsx` | BUG-001 / US-076 |
| 18 | In CI the try-on gate test in `try-on.spec.ts` is skipped (it reads `PUBLIC_STORE_DOMAIN` from the Playwright process, but CI only writes it to `.env`), and the uploaded `playwright-report` artifact is probably empty (CI reporter is `github`). | `.github/workflows/test.yml`, `playwright.config.ts`, `tests/e2e/try-on.spec.ts` | Proposed fix (workflow change) |
| 19 | `PUBLIC_CUSTOMER_ACCOUNT_API_URL` is listed in `.env.example` but neither the app nor Hydrogen 2026.4.7's runtime reads it (only Hydrogen's `Env` type declares it; the client uses `SHOP_ID`). | grep in `app/` and `node_modules/@shopify/hydrogen/dist` | Information |
| 20 | Shopify pages (`pages.$handle.tsx`) inject their body HTML through `RichText`'s `html` prop without an allow list; blog articles use `SafeHtml` (US-044). | `app/routes/pages.$handle.tsx`, `components/RichText.tsx` | Proposed follow-up |
| 21 | ~~The cart action copied the posted `redirectTo` into the `Location` header without a check (open redirect).~~ Resolved: it goes through `toSafeRedirectPath`; an unsafe target is ignored (the cart change applies, 200 without `Location`); covered by `cart-actions.test.ts`. | `app/routes/cart.tsx` | Fixed |
| 22 | The footer's copyright line (`text-white/45` on the dark footer) fails WCAG colour contrast (axe `color-contrast`, serious). Found by the US-079 axe scans; outside the product page redesign, so not fixed there. | `app/components/layout/Footer.tsx`, axe | Separate issue |
| 23 | Store data: 20 of the 21 Silver variants of the round signet ring carry the gold ring photo in Shopify. The product page picks the Silver thumbnail from a variant whose photo no Gold variant uses (US-079), but the gallery's lead image for Silver / 5 etc. is still the gold photo. The real fix is attaching the silver image to those variants in the Shopify admin. | Storefront API, read-only check (2026-12-11) | Store admin |
| 24 | The product page's image parallax uses CSS scroll-driven animations; Firefox has none, so the images there are still (accepted in the US-079 review). | `app/styles/tailwind.css` | Accepted |
| 25 | On a loaded machine, the full parallel `npm test` run times out in tests that use real timers (`PageLayout`, `OrderRatings*`, `Preferences*`); they pass alone and with `--maxWorkers=4`. A clean `origin/main` worktree showed the same failures on the same machine (2026-12-11). | `vitest run` vs `--maxWorkers=4` | Proposed: raise `testTimeout` or limit workers |
