# Jeweliette

Jeweliette is a headless e-commerce storefront for a fashion jewelry and accessories brand
(earrings, rings, bracelets, necklaces, pendants, charms and watches). It is built with
[Shopify Hydrogen](https://shopify.dev/docs/storefronts/headless/hydrogen) and deployed to
Shopify Oxygen. Besides the usual catalog, search, cart and customer account, the current
code offers:

- A **top-selling hero slideshow** on the home page, with autoplay and product links
- **Favorites** and a **fitting room** saved to the customer's account
- A **preference profile**: allergies, skin tone and undertone, ring sizes, preferred
  materials, colours and gemstones; it can be edited, exported and deleted. Skin tone is
  stored but does not yet change suggestions or try-on
- **Personalised suggestions** based on favorites and preferences
- **Allergen warnings** before adding a piece to the bag, when the product's allergen data
  entered in Shopify matches the shopper's allergies (a warning aid, not a safety guarantee),
  and a ring-size guide
- **Front-camera try-on** for earrings and necklaces that have a try-on overlay, on a phone
  (desktop shows a QR code), including a multi-piece look from the fitting room
- **Restricted customization** on products the merchant enables: a gem colour from an
  allowed list and an engraving up to a set length, both chosen in a Personalize
  dialog, with a live engraving preview and character validation; personalization adds a
  charge (a Shopify variant, added as a child cart line)
- **Order ratings and reviews** (US-058 to US-061): 1–5 stars per product of a fully
  delivered order, plus an optional comment published after review in the Shopify admin;
  the product page shows the average, the count and the published comments,
  which shoppers sort and filter by stars
- A **3D product viewer** for products with a 3D model in Shopify, falling back to the
  image gallery (US-011, US-013)
- A **feedback** page (`/feedback`, linked from the footer) where shoppers send feedback
  about the store, read and triaged by the team in the Shopify admin (US-063)
- A **Trending** page (`/trending`) showing the editorial `trending` collection managed in
  Shopify (US-076)
- The **Journal** blog (US-044), with articles kept in `content/blog/journal/` and synced
  with `npm run blog:sync`
- **Care instructions** on the product page, from care profiles approved in Shopify (US-077)
- **English (US), Portuguese (Portugal) and French**: language selection and a fully
  translated interface; catalog content is translated in Shopify ([docs/i18n.md](docs/i18n.md))

Planned work and its status are tracked in the iteration documents
([docs/iterations/](docs/iterations/)) and GitHub issues, not here.

## Tech stack

Hydrogen 2026.4 · React Router 7 (file-based routes) · React 18 · TypeScript (strict) ·
Tailwind CSS 4 · Vite · Vitest + Testing Library · Playwright. Data comes from the Shopify
Storefront API and Customer Account API (GraphQL).

## Prerequisites

- Node.js 22 or 24
- Access to the Shopify store (to get API tokens), or use [mock.shop](https://mock.shop) for
  a read-only demo catalog

## Setup

```bash
npm install
cp .env.example .env    # then fill in the values
npm run dev             # http://localhost:3000
```

`.env.example` lists the variables:

| Variable | Purpose |
| --- | --- |
| `SESSION_SECRET` | Signs the session cookie (required) |
| `PUBLIC_STORE_DOMAIN` | `*.myshopify.com` domain, or `mock.shop` |
| `PUBLIC_STOREFRONT_API_TOKEN`, `PRIVATE_STOREFRONT_API_TOKEN`, `PUBLIC_STOREFRONT_ID` | Storefront API access |
| `PUBLIC_CUSTOMER_ACCOUNT_API_CLIENT_ID`, `PUBLIC_CUSTOMER_ACCOUNT_API_URL`, `SHOP_ID` | Customer Account API (login, `/account`) |
| `PRIVATE_ADMIN_API_CLIENT_ID`, `PRIVATE_ADMIN_API_CLIENT_SECRET` or `PRIVATE_ADMIN_API_TOKEN` | Server-only Admin API access (`read_metaobjects`, `write_metaobjects`) for order ratings, rating comments and product reviews (US-058 to US-060) and chatbot messages to the team (US-074): a Dev Dashboard app's client credentials, or a legacy custom app's token. Optional: without them ratings and reviews show as unavailable and messages cannot be sent. See [docs/architecture.md → Order ratings](docs/architecture.md#order-ratings-us-058) |
| `BLOG_PUBLISHER_CLIENT_ID`, `BLOG_PUBLISHER_CLIENT_SECRET` | Local only, for `npm run blog:sync` and `npm run blog:images` (US-044): a Dev Dashboard app with `write_content` (and `write_files` for images), in the store's organization. Not used by the storefront; never deploy or prefix with `PUBLIC_`. See [docs/blog.md](docs/blog.md) |
| `CARE_CONTENT_CLIENT_ID`, `CARE_CONTENT_CLIENT_SECRET` | Local only, for `npm run care:sync` (US-077): a Dev Dashboard app with `read/write_metaobject_definitions`, `read/write_metaobjects` and `read/write_products`, in the store's organization. Not used by the storefront; never deploy or prefix with `PUBLIC_`. See [docs/care.md](docs/care.md) |
| `PUBLIC_CHECKOUT_DOMAIN` | Checkout domain for analytics consent and the CSP (read in `root.tsx` and `entry.server.tsx`) |
| `CHAT_LLM_PROVIDER`, `CHAT_LLM_API_KEY`, `CHAT_LLM_MODEL` | Server-only US-072 product chatbot: Gemini API key from Google AI Studio, provider (default `gemini`) and model (default `gemini-3.5-flash-lite`). Without a key the deterministic product fallback is used. Never prefix with `PUBLIC_`. See [docs/chatbot.md](docs/chatbot.md) |

With the Shopify CLI linked to the storefront, `npx shopify hydrogen env pull` fills `.env`.
Never commit `.env` or real tokens.

**Customer accounts locally**: the Customer Account API needs a public HTTPS domain. Follow
steps 1–2 of
[Shopify's guide](https://shopify.dev/docs/custom-storefronts/building-with-the-customer-account-api/hydrogen#step-1-set-up-a-public-domain-for-local-development).

**Sign-in** uses Shopify Customer Accounts: `/account/login` redirects to Shopify's hosted
login and `/account/authorize` completes it; the storefront keeps no passwords or identity
store of its own. Sign in with Google (US-078) is Shopify Customer Accounts' social sign-in,
enabled in the Shopify admin with a Google Cloud OAuth client; its credentials stay in
Shopify, never in this repository. After login the shopper returns to a validated
same-origin `return_to`. See
[docs/architecture.md → Customer authentication](docs/architecture.md#customer-authentication).

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with GraphQL codegen |
| `npm run build` | Production build (runs codegen) |
| `npm run preview` | Build and serve the production bundle on port 3000 |
| `npm run typecheck` | Route typegen + `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` / `npm run test:watch` | Unit and component tests (Vitest) |
| `npm run test:coverage` | Unit and component tests with coverage thresholds (what CI runs) |
| `npm run test:e2e` | End-to-end tests (Playwright) |
| `npm run blog:sync` | Syncs the local Journal articles to Shopify: creates missing ones unpublished, updates managed fields; dry run unless `-- --write` (see [docs/blog.md](docs/blog.md)) |
| `npm run blog:images` | Uploads the Journal images in `content/blog/journal/images/` and places them in their articles; dry run unless `-- --write` |
| `npm run care:sync` | Creates the US-077 care model, the reviewed care profiles (always unapproved) and the listed product assignments in Shopify; create-only, dry run unless `-- --write` (see [docs/care.md](docs/care.md)) |
| `npm run demo-reviews:seed` | Creates the US-061 demo reviews (seeded on 2026-12-16); dry run by default; `-- --write --store=<domain>` creates the missing ones, only after the feature is deployed (see [docs/demo-reviews.md](docs/demo-reviews.md)) |
| `npm run demo-reviews:remove` | Deletes the demo reviews of the manifest: dry run by default, same write flags and approval |
| `npm run demo-reviews:field` | Alternative way to add (or with `--undo` delete) the `submitted_at` comment field, which this store already has: dry run by default, same write flags and approval |
| `npm run blog:checklist` | Regenerates the Journal image checklist (`content/blog/journal/images/README.md`) |
| `npm run test:staging:ratings` | Opt-in US-058 storage checks against a real staging store; never in CI (see [docs/testing.md](docs/testing.md)) |
| `npm run test:staging:google-sign-in` | Opt-in US-078 Playwright check of the Google option on the staging storefront (desktop and phone); needs `STAGING_URL`; never in CI |
| `npm run codegen` | Regenerate GraphQL types (`*.generated.d.ts`) and route types |

## Project structure

```
server.ts                 Oxygen worker entry
app/
  root.tsx                Root loader and HTML layout
  routes/                 Pages, actions and JSON endpoints (api.*)
  components/             UI by area: account, blog, cart, collections, fitting-room,
                          layout, product, search, shared, try-on
  lib/                    Domain logic: catalog fragments, customization, profile,
                          recommendation, ratings, try-on, search filters, i18n,
                          blog, care, safe HTML, session, Hydrogen context
  graphql/customer-account/  Customer Account API documents
  graphql/admin/          Admin API documents (ratings, reviews, messages and feedback server-side; blog and care scripts)
  styles/tailwind.css     Theme tokens
tests/unit|components|e2e
tests/staging             Opt-in checks against a real store (not in CI)
content/blog/journal/     Journal articles (JSON, English); images/ holds the image checklist and upload manifest
content/care/             Care profiles (JSON) and product assignments for care:sync (US-077)
scripts/                  Local Node scripts (Journal sync, images and checklist; care profiles sync)
docs/                     Documentation (see below)
```

## Testing

```bash
npm test             # unit + component
npx playwright install chromium   # once
npm run test:e2e     # builds, starts preview, runs Playwright
```

CI runs lint, typecheck, unit/component tests with coverage thresholds and E2E (against
mock.shop) on every pull request and on pushes to `main`. It has no separate `npm run build`
step: the E2E job builds the app through `npm run preview` (`shopify hydrogen preview --build`,
without `--codegen`).
See [docs/testing.md](docs/testing.md).

## Contributing

- **Issues**: use the templates in `.github/ISSUE_TEMPLATE/`: user story (`US-NNN`), task
  (`TASK-NNN`), bug (`BUG-NNN`) and epic (`ENN`). Tasks are sub-issues of their story.
- **Branches**: from `main`, named `<type>/<short-name>`, e.g. `feat/us-046-language-switch`,
  `fix/bug-014-metafield-lists`, `docs/...`, `chore/...`, `refactor/...`.
- **Commits**: [Conventional Commits](https://www.conventionalcommits.org/), with the story
  or bug ID as scope where there is one: `feat(US-004): ...`, `fix(BUG-006): ...`.
- **Before committing**: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`
  (and `npm run codegen` if GraphQL changed), and `npm run test:e2e` when it can run.
- **Pull requests**: fill in `.github/pull_request_template.md` (Summary, Task, Notes for
  reviewers). PRs need review by at least one member. See the
  [Definition of Done](docs/dod.md).
- Every push, on any branch, is deployed to Oxygen by
  `.github/workflows/oxygen-deployment-*.yml`; that workflow does not wait for the tests.

## Documentation

| Document | Contents |
| --- | --- |
| [docs/architecture.md](docs/architecture.md) | Structure, data flow, "Where do I change X?", known issues |
| [docs/i18n.md](docs/i18n.md) | Languages and translations |
| [docs/responsive.md](docs/responsive.md) | Breakpoints, touch targets, mobile testing |
| [docs/testing.md](docs/testing.md) | Testing policy, test layout and how to run tests |
| [docs/blog.md](docs/blog.md) | Blog pages, article layout blocks, Journal articles, images and the sync scripts (US-044) |
| [docs/care.md](docs/care.md) | Product care instructions, the Shopify care model, approval workflow and `care:sync` (US-077) |
| [docs/demo-reviews.md](docs/demo-reviews.md) | Demo reviews: content, order of the steps, seed, removal and the `submitted_at` field |
| [docs/feedback.md](docs/feedback.md) | Store feedback (US-063): the form, abuse and privacy controls, the `store_feedback` definition to create by hand, team triage and tests |
| [docs/chatbot.md](docs/chatbot.md) | Chatbot (US-072 to US-074): retrieval, store policies, messages to the team and their Shopify setup, Gemini grounding and env setup, API contract, fallback and tests |
| [docs/design.md](docs/design.md) | Domain model and design decisions |
| [docs/dod.md](docs/dod.md) | Definition of Done |
| [docs/iterations/](docs/iterations/) | Per-iteration vision, MVP, retrospective |
| [CLAUDE.md](CLAUDE.md) / [AGENTS.md](AGENTS.md) | Rules for AI coding agents |
