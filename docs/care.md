# Product care instructions (US-077)

A shopper reads care instructions for a product's materials and components on its product
page. The content lives in Shopify as reusable **care profiles** that the store admin
approves; the storefront only displays approved content and never writes advice of its own.

> **Status (2026-12-02):** storefront code, script and tests done. On
> `xujg7b-as.myshopify.com`, one approved `npm run care:sync -- --write` run created the two
> definitions, the six profiles (all unapproved) and the eight product assignments;
> crystal-necklace and customization were left unassigned. The store admin then reviewed
> and **approved all six profiles** in the Shopify admin, with **only `general-care`** as the
> general fallback, so unassigned products show `general-care`.

> **AI assistance.** The profile texts in `content/care/profiles/` were written with AI
> assistance from the store's product data. They are **not manufacturer-certified**: the
> store admin's approval is a merchant review, not a manufacturer check. Re-check them with
> the manufacturer when possible, and follow the [Approval workflow](#approval-workflow) for
> any new or changed profile.

- [What the shopper sees](#what-the-shopper-sees)
- [Data model in Shopify](#data-model-in-shopify)
- [Content in the repository](#content-in-the-repository)
- [The care:sync script](#the-caresync-script)
- [Approval workflow](#approval-workflow)
- [Translations](#translations)
- [Code map](#code-map)
- [Tests](#tests)
- [Known limitations](#known-limitations)

## What the shopper sees

Every product page has a **Care instructions** section under the purchase actions, after
Details and Materials and before Shipping (`components/product/CareInstructions.tsx`, a
`ProductDisclosure` since US-079: bold heading with one line icon, plain topics with thin
dividers; see [product-page.md](product-page.md)). It is a native `<details>`/`<summary>`:
reachable with Tab, opened and closed with Enter or Space, with a 52 px tall toggle and the
global focus outline. The topics are a definition list (`<dl>`), so screen readers announce
each topic name with its text.

What it contains is decided by `resolveProductCare()` (`app/lib/care/care.ts`):

| Situation | Shown |
| --- | --- |
| The product's assigned profile is approved | "Written for the complete piece: …" (the profile's materials and components), then Usage precautions, Cleaning, Drying, Storage and Long-term maintenance |
| …and the product is a watch and the profile has watch water guidance | Also **Water exposure and watch care**, with that text |
| No assigned profile, or it is not approved, and an approved general fallback exists | "General care guidance. For advice specific to this piece, please contact us." and the fallback's topics; never materials or water guidance |
| No approved profile and no approved fallback, or the lookup failed | "Approved care instructions for this piece are not available yet. Please contact us for advice before cleaning it or exposing it to water." |

Rules behind the table:

- **Only `approved = true` is shown.** Any other value (false, empty, missing) counts as
  not approved. The loader drops unapproved profiles before the page data is serialized, so
  unapproved text never reaches the browser through the product page.
- **One profile per product.** The product metafield holds a single reference, and the page
  never merges profiles, so two sets of instructions cannot contradict each other. A product
  made of several materials gets a profile written for that exact combination; the method in
  it must suit every component (for example a dry cloth only when mother-of-pearl is present,
  even though steel alone would tolerate a damp cloth).
- **No assumed water resistance.** Water guidance comes only from the watch profile's own
  field, only when that profile is approved and assigned to a product in the Watches
  taxonomy category (`gid://shopify/TaxonomyCategory/aa-6-11`, matched by id so it works in
  every language). An empty field shows nothing.
- **No invented advice.** All text is Shopify content. The code has no material-specific
  wording; the contact message is the only care-related sentence in the dictionaries.
- Empty topics are hidden; a profile with no topic at all counts as absent.
- If several approved fallbacks exist, the oldest (lowest id) is used.

## Data model in Shopify

Created by `npm run care:sync -- --write` (see below) or by hand with the same keys.
Constants: `app/lib/care/model.ts`; inputs: `app/lib/care/profile-content.ts`.

**Metaobject definition `jeweliette_care_profile`** ("Care profile"): merchant-owned (no
`$app:` prefix), so it is edited in Settings → Custom data and Content → Metaobjects.
Storefront access `PUBLIC_READ`; *Translations* capability on; no publishable (draft/active)
or online store capability. Admin access is left to Shopify's default for merchant-owned
types: the Admin API only accepts `MERCHANT_READ`/`MERCHANT_READ_WRITE` there, which would
lock every app, including the script, out.

| Key | Type | Purpose |
| --- | --- | --- |
| `title` | Single line text (required) | Admin label and display name, e.g. "Gold-plated stainless steel with cubic zirconia". Not shown to shoppers |
| `materials` | List of single line text | Every material and component the profile was written for; shown as "Written for the complete piece: …" |
| `usage_precautions` | Multi-line text | Shown as Usage precautions |
| `cleaning` | Multi-line text | Shown as Cleaning |
| `drying` | Multi-line text | Shown as Drying |
| `storage` | Multi-line text | Shown as Storage |
| `long_term_maintenance` | Multi-line text | Shown as Long-term maintenance |
| `watch_water_guidance` | Multi-line text | Watches only: the approved water and maintenance information for that watch and strap. Leave empty if unknown |
| `approved` | True or false | Only `true` is shown. Created as `false` |
| `general_fallback` | True or false | Marks the general profile shown on products without an approved profile. It must name no materials and give no water guidance |

Multi-line text is rendered as plain text: each line is a paragraph. No HTML or rich text
is accepted, so nothing needs sanitising.

**Product metafield `jeweliette.care_profile`** ("Care profile"): type *Metaobject*
(`metaobject_reference`) limited to `jeweliette_care_profile`, storefront access
`PUBLIC_READ`, pinned on the product page in the admin. One profile per product; leave it
empty when the product's materials are unclear.

No product-specific override field exists: a single reference per product is enough for
the acceptance criteria, and a product whose materials differ from every profile gets a
profile of its own.

Both definitions use names that did not exist in the store on 2026-12-02 (checked with a
read-only inventory: no `jeweliette` namespace and no care metaobject type).

## Content in the repository

```
content/care/
  profiles/<handle>.json   one profile per file (file name = handle)
  assignments.json         product handle → profile handle, with the reason; and the
                           products left unassigned, with the reason
```

A profile file has the metaobject fields above (except `approved`, which is rejected:
approval happens only in Shopify) plus `review_notes`, which never leaves the repository:

- `source_data`: which product data justified the materials (metafields, description);
- `reviewer_checks`: what the reviewer must confirm before approving.

Validation (`validateProfile`, `validateProfileSet`, `validateAssignments`; checked against
the real files by `tests/unit/care-profile-content.test.ts`): every topic is required; a
specific profile names its materials; the fallback names none and has no water guidance; at
most one fallback; the fallback is never assigned; every product is listed once.

### Proposed profiles (from the 2026-12-02 inventory)

Materials were taken from `shopify.jewelry-material`, `shopify.watch-material`,
`custom.gemstone` and the product descriptions. Category names alone were never used.

| Profile | Products | Main point to check |
| --- | --- | --- |
| `plated-stainless-steel` | marea-earrings, turtle-hoop-charm, customizable-round-signet-ring | No other component; damp cloth safe for the plating |
| `plated-stainless-steel-zirconia` | aura-bracelet, gold-butterfly-earrings | The "Ruby" personalization stone; how stones are set |
| `plated-stainless-steel-mother-of-pearl-zirconia` | moonlight-eye-bangle | "pearls" vs "mother-of-pearl"; the description's water claim is deliberately not repeated |
| `plated-zinc-crystal` | teardrop-pave-necklace | Zinc or zinc alloy; what the crystals are |
| `watch-stainless-steel-faux-leather` | heart-watch-with-animal-engraving | The watch's real water-resistance rating; which part is which material |
| `general-care` (fallback) | none (fallback) | Safe for every piece the store sells |

Left unassigned: **crystal-necklace** (only generic "metal" and "precious/semi-precious
stones", no description) and **customization** (the personalization charge, not a piece).
Both show the fallback once it is approved, otherwise the contact message. Full notes are in
each profile file.

## The care:sync script

```bash
npm run care:sync              # dry run: reads only, prints the plan
npm run care:sync -- --write   # creates what the plan lists
```

`scripts/sync-care-profiles.ts`, with the shared plumbing in `scripts/admin-script.ts` (also
used by the Journal scripts). It:

1. validates every local file before any request, and stops on a problem;
2. reads `PUBLIC_STORE_DOMAIN` and rejects anything but a bare `*.myshopify.com` domain
   (mock.shop and custom domains are refused);
3. exchanges `CARE_CONTENT_CLIENT_ID`/`CARE_CONTENT_CLIENT_SECRET` for a token (client
   credentials grant). The token stays in memory and is never printed. No other
   credentials are tried, so the ratings (`PRIVATE_ADMIN_API_*`) and blog
   (`BLOG_PUBLISHER_*`) apps are never used;
4. prints the store, the granted scopes, the definitions to create, the profiles to create,
   the products to assign and the products left without a profile, with the reason;
5. with `--write` only: creates the metaobject definition, the metafield definition, the
   missing profiles (always `approved = false`) and the care metafield of listed products
   that have none.

It is **create-only and idempotent**. It never updates or deletes: an existing profile is
kept as it is (including its text and approval), a product that already has a care profile
is never reassigned (a different value is reported as a conflict), products not listed in
`assignments.json` are untouched, and no other product field (title, price, description,
images, variants, tags, collections, status) is ever sent. If an existing definition
differs from the model, the run stops before writing anything. Rerunning after a successful
run reports "Nothing to change."

To change a profile's text after it was created, edit it in the Shopify admin (and keep the
JSON file in step for the record): the script will not overwrite it.

### App and environment

A Dev Dashboard app in the store's organization, installed on the store, with exactly these
scopes: `read_metaobject_definitions`, `write_metaobject_definitions`, `read_metaobjects`,
`write_metaobjects`, `read_products`, `write_products`. Put its client ID and secret in the
local `.env` as `CARE_CONTENT_CLIENT_ID` and `CARE_CONTENT_CLIENT_SECRET` (names only in
`.env.example`). The storefront does **not** use these variables; never set them in Oxygen
and never prefix them with `PUBLIC_`. The storefront reads profiles through the public
Storefront API token it already has.

## Approval workflow

1. Run `npm run care:sync` and read the plan; the project owner approves it before
   `npm run care:sync -- --write` is run once.
2. For each profile, open Content → Metaobjects → **Care profile** in the Shopify admin and
   compare the text with the `reviewer_checks` in `content/care/profiles/<handle>.json`.
   Check the materials and instructions with the merchant or manufacturer; edit the text in
   the admin if needed.
3. Only then set **Approved** to true and save. The product page shows the profile after
   the normal cache refresh: the Storefront queries use Hydrogen's default `CacheShort`
   (max-age 1 s, stale-while-revalidate 9 s, checked in Hydrogen 2026.4.7), so about ten
   seconds plus Shopify's own propagation. No code change or deploy is needed.
4. Approve `general-care` only once its text is safe for every piece the store sells.
5. To assign or change a profile later, edit the product's **Care profile** metafield in the
   admin. To withdraw a profile, set Approved to false: affected products fall back to the
   general profile or the contact message.
6. For a new combination of materials, add a profile in the admin (or a new JSON file and a
   `care:sync` run) and assign it; never assign a profile written for different materials.

## Translations

The interface labels (`product.care.*`) are in `app/lib/messages/{en,pt,fr}.ts`. Profile
text is Shopify content: the definition has the *Translations* capability, so its text
fields appear in Translate & Adapt under Metaobjects → Care profile. Both storefront queries
use `@inContext` with the active language; a field without a translation comes back in
English (Shopify's normal fallback). The `approved`, `general_fallback` and list values
other than `materials` are not translated. The profiles were written in English only.

## Code map

| Concern | File |
| --- | --- |
| Model constants (type, namespace, keys) | `app/lib/care/model.ts` |
| Parsing, approval rule, decision, Storefront fragment | `app/lib/care/care.ts` |
| Fallback lookup for the product loader | `app/lib/care/care.server.ts` |
| Product query and loader wiring | `app/routes/products.$handle.tsx` (`careProfile` in `PRODUCT_FRAGMENT`) |
| Accordion | `app/components/product/CareInstructions.tsx` |
| Watches taxonomy gate | `app/lib/taxonomy.ts` (`watches`) |
| Content validation, Admin inputs, sync plan | `app/lib/care/profile-content.ts` |
| Admin documents (no update or delete) | `app/graphql/admin/CareProfiles.ts` |
| Script | `scripts/sync-care-profiles.ts`, `scripts/admin-script.ts` |
| Content | `content/care/` |

The fallback query runs only when the product has no approved profile, after the
recommendation query has started, and its failure shows the contact message instead of an
error.

## Tests

| Layer | File | What it proves |
| --- | --- | --- |
| Unit | `tests/unit/care.test.ts` | Approved, unapproved, missing and wrong-type profiles; fallback order; watch with and without water guidance; no water guidance for non-watches or fallbacks; multi-material profile; empty (untranslated) topics; fragment keys match the model |
| Unit | `tests/unit/care-loader.test.ts` | No extra query with an approved profile; fallback query in the active language with no hardcoded language; failures and empty answers show the contact message; watch detection by taxonomy id |
| Unit | `tests/unit/care-profile-content.test.ts` | Content rules, Admin inputs (unapproved creation, storefront access, metaobject validation), definition mismatch detection, the sync plan, and the real `content/care` files |
| Unit | `tests/unit/sync-care-profiles.test.ts` | The script against a fake Shopify: domain and credential checks before any request, dry run writes nothing, write creates only what is missing with `approved = false`, idempotent rerun, merchant assignments never overwritten, failures reported, token never printed |
| Component | `tests/components/product/CareInstructions.test.tsx` | The four states, topic order, materials, water guidance, plain-text paragraphs, keyboard focus, PT and FR labels with Shopify text unchanged |
| Component | `tests/components/product/ProductPage.test.tsx` | The loader returns only approved content; the section renders after Materials; contact message without data |
| E2E | `tests/e2e/care.spec.ts` | On any store: the section's toggle is at least a 44 px target, opens and closes with Enter, shows topics or the contact message, and fits a 375 px screen. The approved-profile test skips when no product has an approved profile (mock.shop in CI, or before approval) |

Not covered automatically: real Shopify translation of profile text, the cache delay after
an admin edit, and screen reader output. See the manual checks in the US-077 pull request.

## Known limitations

- **Unapproved text is publicly readable through the Storefront API.** Storefront access is
  required for the page to read profiles, and the Storefront API cannot filter by field, so
  anyone with the public token can query unapproved drafts. The product page never shows
  them. If drafts must stay private, enable the definition's *publishable* (draft/active)
  capability and keep drafts in Draft: that needs a code change to also require `ACTIVE`.
- **Approval is a single boolean**, with no record of who approved what or when beyond
  Shopify's own update time.
- **Local files and Shopify can drift**: after creation, Shopify is the source of truth for
  profile text.
- **One profile per product, not per variant.** Gold and silver variants of a plated piece
  share a profile, so profiles describe both finishes. A product whose variants differ in
  materials needs a profile that covers every variant, or no profile.
- **Personalization stones** (gem options such as "Ruby") are not separate components in the
  data; the reviewer checks call them out for the affected products.
- Fallback selection reads at most 25 profiles (`CARE_FALLBACK_SCAN_LIMIT`).
- The script requires the app and the store to be in the same Shopify organization (client
  credentials grant), like the other scripts.
