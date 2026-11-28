# Blog: the Journal (US-044)

**US-044:** as a shopper, I want to read blog articles, so that I learn about the brand and
the pieces. This page covers the shopper-facing blog, the local article drafts and the
script that creates them in Shopify as unpublished articles.

Out of scope (separate stories, not built): comments, blog search, newsletter, related
articles, author pages and tag filters.

## Shopper pages

| Path | Route file | Shows |
| --- | --- | --- |
| `/blogs` | `blogs._index.tsx` | The shop's blogs, or an empty state |
| `/blogs/:blogHandle` (e.g. `/blogs/journal`) | `blogs.$blogHandle._index.tsx` | Article cards, newest first, 9 per page with "Load more"/"Load previous"; an empty state when the blog has no published articles; 404 when the blog does not exist |
| `/blogs/:blogHandle/:articleHandle` | `blogs.$blogHandle.$articleHandle.tsx` | Title, publish date, author (when set), excerpt, featured image with its alt text (or a placeholder), content, tags, and a link back to the blog; 404 when the blog or article does not exist |

- **Data:** Storefront API (`unauthenticated_read_content`). Queries declare `$language`/
  `$country` with `@inContext`; Hydrogen fills them from the active locale, so Shopify returns
  translated titles, excerpts and bodies when they exist. Only **published** articles are
  visible to the Storefront API.
- **Navigation:** the footer's "Discover" list links to the Journal
  (`JOURNAL_BLOG_HANDLE` in `app/lib/blog/journal.ts`, the one place the handle is written).
- **SEO** (`contentMeta()` in `app/lib/blog/content.ts`): `<title>`, `description`,
  `og:type`/`og:title`/`og:description`, `og:image` (+ alt) and `article:published_time`.
  Shopify's SEO title and description win; otherwise the article title and excerpt are used,
  then a translated fallback. Descriptions are cut to 160 characters.
- **UI strings** are in `app/lib/messages/{en,pt,fr}.ts` under `blog.*`, `footer.journal`,
  `meta.blogsDescription` and `meta.articleFallback`. Article text is Shopify content and is
  never translated in code.
- **Components:** `components/blog/ArticleCard.tsx`, `ArticleByline.tsx`, `ArticleTags.tsx`;
  `components/shared/ImagePlaceholder.tsx`; article typography reuses `components/RichText.tsx`.
- **No featured image:** cards and the article header show an empty 16:9 box
  (`ImagePlaceholder`), hidden from assistive technology (`aria-hidden`), with no message.

### Safe article HTML

Article bodies are rendered with `components/shared/SafeHtml.tsx`, never with
`dangerouslySetInnerHTML`. `app/lib/safe-html.ts` parses the HTML into a tree that keeps only
an allow list of elements and attributes, and React builds the elements, escaping all text.

- Removed with their content: `script`, `style`, `iframe`, `object`, `embed`, `svg`, `form`,
  `video` and similar. Unknown elements (e.g. `div`) are unwrapped and their text is kept.
- Attributes: only `href`/`title` on links, `src`/`alt`/`width`/`height` on images,
  `colspan`/`rowspan` on cells and the restricted data attributes below. Event handlers,
  `style`, `class` and any other attribute are dropped.
- Links keep relative paths, fragments and `http(s)`/`mailto`/`tel` URLs (obfuscated schemes
  such as `java\tscript:` are caught); absolute links get `rel="noopener noreferrer"`.
- An `h1` in the body becomes `h2`, so the article title stays the page's only `h1`.
- No dependency was added. Embedded videos or iframes in an article body are **not shown**.

### Layout blocks

| Block | Markup | Rendering |
| --- | --- | --- |
| Headings, paragraphs, lists, links, emphasis | `h2`–`h6`, `p`, `ul`/`ol`/`li`, `a`, `strong`/`em` | Article typography (`RichText`); `h2`/`h3` clear floating figures |
| Quote | `<blockquote>` | Tinted box |
| Pull quote | `<blockquote data-variant="pull">` | Large centered display text between two rules |
| Separator | `<hr>` | Short centered rule |
| Figure | `<figure>` with optional `<figcaption>` | Full text width, caption below |
| Figure layout | `data-layout="wide"` | Wider than the text from `lg` up |
| | `data-layout="inline"` | Floats right at 40% width from `md` up |
| | `data-layout="half"` | Floats left at 50% width from `md` up |
| | `data-layout="pair"` | A frame for two slot figures, side by side from `sm` up |
| Image slot | `data-image-slot="01"` (a short lower-case id) and `data-ratio` | See below |
| Image | `<img src alt width height>` | Only as the single image of a non-pair figure, only with an `https://cdn.shopify.com/` source and an `alt` attribute; always `loading="lazy"` |

- Ratios (`data-ratio`): `16:9`, `21:9`, `3:2`, `4:3`, `1:1`, `4:5`, `3:4` (width:height).
- Every value is checked against a fixed list and mapped to classes written in `SafeHtml.tsx`
  (`LAYOUT_CLASSES`, `RATIO_CLASSES`); classes from the source are never used. Unknown values
  are dropped. On phones every figure is full width.
- Figures nest only directly inside a pair (and lose their own layout there); a figure nested
  anywhere else is unwrapped.
- **Placeholders:** a slot figure without an image renders an empty box with the slot's
  aspect ratio (`ImagePlaceholder`, `aria-hidden`). If the figure has no caption, the whole
  figure is hidden from assistive technology. No technical message is shown.

Shopify pages (`pages.$handle.tsx`) still inject their HTML through `RichText`'s `html` prop;
moving them to `SafeHtml` is a proposed follow-up outside this story.

## Local drafts

`content/blog/journal/<handle>.json`, one file per article, versioned in Git. English only:
Portuguese and French come from Shopify translation (see below).

| Field | Sent to Shopify | Rule |
| --- | --- | --- |
| `handle` | yes | lower-case words joined by hyphens; must equal the file name |
| `status` | no | always `"draft"` (articles are created unpublished) |
| `title`, `excerpt`, `author` | yes (`excerpt` as the summary) | required |
| `tags` | yes | non-empty list |
| `body_html` | yes | only `p`, `h2`, `h3`, `ul`, `ol`, `li`, `strong`, `em`, `blockquote`; no attributes |
| `seo_title`, `seo_description` | yes (metafields `global.title_tag`, `global.description_tag`) | at most 70 and 160 characters |
| `image_url` | yes, with `image_alt`, when not `null` | `null` or an `https` URL Shopify can download |
| `image_alt` | with the image | English alt text |
| `image_prompt` | **no** | prompt for an image model (16:9, no text, logos or watermark) |
| `review_notes` | **no** | facts to check and TODOs for the reviewer |

The drafts only use facts found in this repository (vision, MVP status, UI copy and code).
Anything that could not be verified is a `review_notes` item, not public text.
`tests/unit/blog-drafts.test.ts` checks every file against these rules.

Images: no image is generated or uploaded. To add one, generate it from `image_prompt`, host
it (for example in Shopify admin → Content → Files), and set `image_url` before running the
script, or add the image to the article in the Shopify admin afterwards.

## Publishing drafts to Shopify

`scripts/publish-blog-drafts.ts`, run with `npm run blog:drafts` (Node type stripping, no
build step). It reads `.env` when present; shell variables take precedence.

### One-time app setup (store owner)

1. In the Shopify **Dev Dashboard**, create an app in the **same organization as the store**
   (the client credentials grant only works then).
2. Give it the Admin API scope **`write_content`** (blogs and articles) and release the version.
3. Install the app on the store.
4. Put its credentials in `.env` (never commit them):

   ```
   BLOG_PUBLISHER_CLIENT_ID=...
   BLOG_PUBLISHER_CLIENT_SECRET=...
   ```

   `PUBLIC_STORE_DOMAIN` must be the store's `*.myshopify.com` domain. These variables are
   for this local script only: do not add them to Oxygen and never prefix them with `PUBLIC_`.
   They are separate from the US-058 ratings credentials (`PRIVATE_ADMIN_API_*`), which the
   script never reads.

### Usage

```sh
npm run blog:drafts              # dry run (default): no changes
npm run blog:drafts -- --write   # creates the missing articles, unpublished
```

Every run:
1. rejects anything but a bare `*.myshopify.com` domain (`mock.shop` included), unknown
   arguments, missing variables and invalid drafts, before any request;
2. exchanges the client ID and secret for an Admin API token (client credentials grant,
   Admin API `2026-04`). The token stays in memory; it is never printed or written to disk.
   If the exchange fails, the run stops and no other credentials are tried;
3. prints the app's granted access scopes (`currentAppInstallation`). Without
   `write_content`, a dry run warns and `--write` stops before creating anything;
4. finds the blog with handle `journal` (exact match) and stops if it does not exist. The blog
   is never created or changed;
5. lists the blog's existing article handles (published or not) and plans: drafts whose handle
   exists are **skipped**, the rest are to be created;
6. prints the store domain, blog title and handle, each handle (create/skip, "no image"), and
   the number to create, skipped and without image.

A dry run stops there. With `--write`, each missing draft is created with `articleCreate` and
`isPublished: false`. Existing articles are never updated, published or deleted. Shopify
`userErrors` are printed per article and make the run exit with code 1; an article Shopify
reports as published is flagged too. The dry run already proves that the credentials, the app
installation, the granted scopes and the read access work.

Running `--write` requires explicit approval of the target domain, the Journal blog, the
number of drafts and the fact that they are unpublished. Credentials being present is not
approval.

### After a write: manual steps

1. **Review** each new article in Shopify admin → Content → Blog posts: facts, tone, author,
   tags and the items in that draft's `review_notes`.
2. Check the **search engine listing** (SEO title and description) of each article. The
   script sets them through the `global.title_tag` / `global.description_tag` metafields,
   which Shopify documents as the storage of a resource's SEO title and description; confirm
   they appear on the first real run.
3. Add a featured image if the article has none.
4. **Publish** each article manually when it is ready. The script never publishes.
5. **Translations:** Portuguese and French come from the store's Online Store translation
   (automatic translation or Translate & Adapt), not from code. After publishing, open the
   article's PT and FR translations in Shopify, check them, and edit where needed. Until a
   translation exists, the storefront shows the English text in every language.
6. Open `/blogs/journal` and an article in EN, PT and FR to confirm.

## Tests

| Layer | File | Proves |
| --- | --- | --- |
| Unit | `tests/unit/safe-html.test.ts` | Allow list, XSS vectors (scripts, handlers, obfuscated `javascript:` links, data URLs), figure layouts, slots and ratios, images only in figures with Shopify CDN sources and alt text, pairs, pull quotes, entities, malformed markup |
| Unit | `tests/unit/blog-content.test.ts` | Paths, description truncation, SEO meta fallbacks |
| Unit | `tests/unit/blog-routes.test.ts` | Loaders: empty blog, 404 for missing blog/article, no hardcoded language; `meta` |
| Unit | `tests/unit/blog-drafts.test.ts` | Draft rules, the 6 versioned drafts, domain/argument checks, plan, unpublished create input |
| Unit | `tests/unit/publish-blog-drafts.test.ts` | Script flow against a fake Shopify: no request before validation, dry run never mutates, write creates only missing drafts, token never printed, userErrors exit 1, token-exchange and missing-blog stops |
| Component | `tests/components/shared/SafeHtml.test.tsx`, `tests/components/blog/ArticleCard.test.tsx` | Safe rendering in the DOM, layout classes, hidden placeholders, lazy images; card placeholder, byline (localized date) and tags |
| E2E | `tests/e2e/blog.spec.ts`, `tests/e2e/footer.spec.ts` | 404 for missing blog/article, blogs index, Journal listing → article (skipped when the store has no Journal or no published article, e.g. mock.shop), no horizontal scroll at 375px, footer link |

The script is never run against Shopify by the tests.
