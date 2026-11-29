# Blog: the Journal (US-044)

**US-044:** as a shopper, I want to read blog articles, so that I learn about the brand and
the pieces. This page covers the shopper-facing blog, the article layout blocks, the local
article content and images, and the scripts that sync them to Shopify.

Out of scope (separate stories, not built): comments, blog search, newsletter, related
articles, author pages and tag filters.

## Shopper pages

| Path | Route file | Shows |
| --- | --- | --- |
| `/blogs` | `blogs._index.tsx` | The shop's blogs, or an empty state |
| `/blogs/:blogHandle` (e.g. `/blogs/journal`) | `blogs.$blogHandle._index.tsx` | Article cards, newest first, 9 per page with "Load more"/"Load previous"; an empty state when the blog has no published articles; 404 when the blog does not exist |
| `/blogs/:blogHandle/:articleHandle` | `blogs.$blogHandle.$articleHandle.tsx` | Title, publish date, author (when set), excerpt, featured image (or a placeholder), content, tags, and a link back to the blog; 404 when the blog or article does not exist |

- **Data:** Storefront API (`unauthenticated_read_content`). Queries declare `$language`/
  `$country` with `@inContext`; Hydrogen fills them from the active locale, so Shopify returns
  translated titles, excerpts and bodies when they exist. Only **published** articles are
  visible to the Storefront API.
- **Navigation:** the footer's "Discover" list links to the Journal
  (`JOURNAL_BLOG_HANDLE` in `app/lib/blog/journal.ts`, the one place the handle is written).
- **SEO** (`contentMeta()` in `app/lib/blog/content.ts`): `<title>`, `description`,
  `og:type`/`og:title`/`og:description`, `og:image` (+ alt) and `article:published_time`.
  Shopify's SEO title and description win; otherwise the article title and excerpt are used,
  then a translated fallback. The storefront appends ` | Jeweliette` to the title, so SEO
  titles must not include it. Descriptions are cut to 160 characters.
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
- Implied end tags are closed as the browser closes them: a block (`p`, heading, list,
  `blockquote`, `pre`, `figure`, `figcaption`, `hr`, `table`) closes an open `p`, and an `li`
  closes an open `li` of the same list. HTML edited by hand in the Shopify admin (for example
  a figure inside a paragraph) therefore renders the same on the server and the client, with
  no hydration error.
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

## Local articles

`content/blog/journal/<handle>.json`, one file per article, versioned in Git. English only:
Portuguese and French come from Shopify translation (see below). 14 articles: 6 about using
the store (tag Brand) and 8 buying guides, style, care and history articles.

| Field | Sent to Shopify | Rule |
| --- | --- | --- |
| `handle` | yes (on create) | lower-case words joined by hyphens; must equal the file name; never renamed |
| `status` | no | always `"draft"` (articles are created unpublished) |
| `title` | on create only | required; titles of existing articles are not updated (the dry run notes a difference) |
| `excerpt` | yes, as the summary (`<p>…</p>`) | required |
| `author` | yes | required (`Jeweliette`) |
| `tags` | yes | from the vocabulary `Guides`, `Style`, `Care`, `History`, `Brand` |
| `seo_title`, `seo_description` | yes (metafields `global.title_tag`, `global.description_tag`) | at most 70 and 160 characters; the title must not contain `\| Jeweliette` |
| `body_html` | yes, with slot markers expanded | see below |
| `image_slots` | the hero image, alt texts and captions, once uploaded | see [Images](#images) |
| `review_notes` | **no** | facts to check and TODOs for the reviewer |

`body_html` may use `p`, `h2`, `h3`, `ul`, `ol`, `li`, `strong`, `em`, `blockquote`
(optionally `data-variant="pull"`), `hr`, `a` (only `href` to a route that exists:
`ARTICLE_LINK_PATHS` in `lib/blog/drafts.ts`) and slot markers:

```html
<figure data-image-slot="01"></figure>
<figure data-layout="pair"><figure data-image-slot="02"></figure><figure data-image-slot="03"></figure></figure>
```

The layout, ratio, image and caption of each marker come from its slot, so they are written
once (`buildArticleBody()` in `lib/blog/article-body.ts`). Every body slot needs exactly one
marker; `pair` slots, and only they, go inside a pair.

The articles only state brand facts found in this repository (vision, MVP status, UI copy and
code). General jewelry history, styling and care advice is phrased cautiously, and every claim
worth checking is a `review_notes` item. `tests/unit/blog-drafts.test.ts` checks every file.

## Images

Every article has a `hero` slot (the featured image, 16:9) and two to four body slots
(`01`, `02`…). Each slot defines `id`, `layout` (`hero`, `content`, `wide`, `inline`, `half`
or `pair`), `ratio`, `subject` (type of image and subject), `alt`, `caption` (or null) and a
ready-to-use `prompt` (subject, style, composition, lighting, aspect ratio; no text, no logos,
no watermark; generic, unbranded jewelry only).

- **Folder:** `content/blog/journal/images/`. Image files are git-ignored; only `README.md`
  and `manifest.json` are versioned.
- **File names:** `<article-handle>--<slot>.<ext>`, e.g. `how-to-choose-a-necklace-length--hero.jpg`
  or `how-to-choose-a-necklace-length--01.jpg`. Extensions `jpg`, `jpeg`, `png`, `webp`, lower
  case. The content must match the extension (checked by its first bytes).
- **Size:** at most 10 MB per file. This is a local limit chosen by this project to keep
  pages light; it is not a Shopify rule.
- **Checklist:** `content/blog/journal/images/README.md` lists every slot with its file
  name, position, layout, ratio, expected image, alt text, caption and prompt. It is generated
  by `npm run blog:checklist`; `tests/unit/blog-image-files.test.ts` fails when it is out of date.
- **Manifest:** `manifest.json` records each uploaded image (Shopify file name, short SHA-256,
  file ID, CDN URL, width, height), keyed by `<handle>--<slot>`. It is written by
  `blog:images` and read by both scripts, so a sync from any checkout keeps uploaded images.
  If a file is deleted in Shopify, remove its entry and rerun `blog:images`.
- **Shopify file names:** `<handle>--<slot>-<first 8 hash characters>.<ext>`. A changed image
  gets a new name and is uploaded again; the old file stays in Shopify Files.

No image is generated, fetched or committed by the scripts.

## Scripts

Both Shopify scripts run locally with `npm run …` (Node type stripping, no build step). They
read `.env` when present; shell variables take precedence. Both are **dry runs by default**.

### One-time app setup (store owner)

1. In the Shopify **Dev Dashboard**, create an app in the **same organization as the store**
   (the client credentials grant only works then).
2. Give it the Admin API scopes **`write_content`** (blogs and articles) and, for images,
   **`write_files`**. Release the version and install (or update) the app on the store.
   A write scope also grants read access.
3. Put its credentials in `.env` (never commit them):

   ```
   BLOG_PUBLISHER_CLIENT_ID=...
   BLOG_PUBLISHER_CLIENT_SECRET=...
   ```

   `PUBLIC_STORE_DOMAIN` must be the store's `*.myshopify.com` domain. These variables are
   for the local scripts only: do not add them to Oxygen and never prefix them with `PUBLIC_`.
   They are separate from the US-058 ratings credentials (`PRIVATE_ADMIN_API_*`), which the
   scripts never read.

Every run first rejects anything but a bare `*.myshopify.com` domain (`mock.shop` included),
unknown arguments, missing variables, invalid drafts and an invalid manifest, before any
request. Then it exchanges the client ID and secret for an Admin API token (client
credentials grant, Admin API `2026-04`; the token stays in memory and is never printed or
written to disk; no other credentials are tried), prints the granted scopes, and finds the
blog with handle `journal` (exact match), stopping if it does not exist. Missing scopes stop a
write run before any change; a dry run only warns. Shopify `userErrors` are printed per item
and make the run exit with code 1.

### `npm run blog:sync`

`scripts/sync-blog-articles.ts`. Needs `write_content`.

```sh
npm run blog:sync              # dry run: prints the plan, changes nothing
npm run blog:sync -- --write   # applies the plan
```

It lists the blog's articles (published or not) and matches them to the local articles by
handle:

- **create:** no article with that handle. Created with `articleCreate` and
  `isPublished: false`.
- **update:** the article exists and a managed field differs. `articleUpdate` sends only the
  changed managed fields: body, summary, tags, author, SEO metafields and, when its hero image
  is uploaded, the featured image with its alt text.
- **unchanged:** every managed field already matches. Bodies are compared ignoring the
  line breaks Shopify adds between tags when it stores HTML (for example after `<li>`).
- **unmanaged:** articles without a local file. Never touched.

The update input never contains `isPublished`, `publishDate`, `handle`, `title` or `blogId`,
so the published state, the publication date, the handle and the title stay as they are; if
Shopify reports a changed published state or date after an update, the run fails. Nothing is
deleted or published, and the blog itself is never changed. The summary prints the domain,
the blog, the number to create, update and skip, and the number of image slots without an
uploaded image.

**Manual edits are overwritten.** Any change made in the Shopify admin to a managed field of
a managed article (body, summary, tags, author, SEO title or description, featured image) is
replaced by the repository version on the next `--write`. Edit the JSON file instead. The
Shopify editor may also remove the `data-*` attributes of figures and pull quotes if a managed
article is edited and saved there; the next sync restores them.

### `npm run blog:images`

`scripts/upload-blog-images.ts`. Needs `write_files` and `write_content`.

```sh
npm run blog:images              # dry run: checks the folder and Shopify, uploads nothing
npm run blog:images -- --write   # uploads new images and places them in their articles
```

1. Checks the folder: valid images, missing slots, invalid files (wrong or upper-case
   extension, empty, over 10 MB, content not matching the extension, two files for one slot)
   and unexpected files (ignored). It lists every missing slot file name under its article,
   and groups slot-like files whose handle matches no current article (for example leftovers
   of a renamed article) apart from other unexpected files. A write run stops if any file is
   invalid.
2. Skips images whose hash matches their manifest entry (already uploaded).
3. Stops a write run if an image's article does not exist in Shopify yet (run `blog:sync`
   first).
4. For each new image: looks for a Shopify file with the same deterministic name. A READY
   file with an image URL is reused; an UPLOADED or PROCESSING file (matched by name and the
   slot's alt text, since it has no URL yet) is polled until READY, with the same limit; a
   FAILED file stops the run with its error, so no duplicate is created. Otherwise `stagedUploadsCreate` (resource `IMAGE`, POST), uploads the file to the
   returned target (parameters first, then the file; the signed URL is never printed),
   `fileCreate` with the resource URL, the slot's alt text, the file name and
   `duplicateResolutionMode: RAISE_ERROR`, then polls the file until it is `READY` (or stops on
   `FAILED`, or after 30 checks two seconds apart). Each READY file is written to the manifest
   at once. `fileStatus`, `alt` and `fileErrors` are read through a `... on File` fragment and
   `image` through `... on MediaImage`, because the polling query uses `node(id:)`, whose
   `Node` type only has `id`.
5. Updates the managed articles that use uploaded images, exactly like `blog:sync`: the slot
   figure gets its `<img>`, the hero becomes the featured image. Missing images keep their
   placeholders.

It never deletes or replaces Shopify files, never touches unmanaged articles and never
publishes. After a partial failure, fix the cause and run it again: uploaded files are in the
manifest or are found by name, and the article updates are recomputed.

### `npm run blog:checklist`

`scripts/write-blog-image-checklist.ts`. Local only: regenerates
`content/blog/journal/images/README.md` from the drafts.

### Order of operations

1. Edit or add `content/blog/journal/<handle>.json`; run `npm run blog:checklist` and the tests.
2. `npm run blog:sync` (dry run), check the plan, then `npm run blog:sync -- --write`.
3. Generate images from the checklist prompts and save them in `content/blog/journal/images/`
   with the exact file names.
4. `npm run blog:images` (dry run), then `npm run blog:images -- --write`. Commit the updated
   `manifest.json`.
5. Review and publish in the Shopify admin (below).

Running a `--write` command requires explicit approval of the target domain, the Journal blog
and the planned creates and updates. Credentials being present is not approval.

### After a write: manual steps

1. **Review** each article in Shopify admin → Content → Blog posts: facts, tone, author, tags
   and the items in that article's `review_notes`.
2. Check each article's **search engine listing** (SEO title and description), stored in the
   `global.title_tag` / `global.description_tag` metafields.
3. **Publish** each article manually when it is ready. The scripts never publish.
4. **Translations:** Portuguese and French come from the store's Online Store translation
   (automatic translation or Translate & Adapt), not from code. After publishing, open the
   article's PT and FR translations in Shopify, check them, and edit where needed. Until a
   translation exists, the storefront shows the English text in every language. A body change
   from a later sync may need the translations reviewed again.
5. Open `/blogs/journal` and an article in EN, PT and FR to confirm.

## Tests

| Layer | File | Proves |
| --- | --- | --- |
| Unit | `tests/unit/safe-html.test.ts` | Allow list, XSS vectors (scripts, handlers, obfuscated `javascript:` links, data URLs), figure layouts, slots and ratios, images only in figures with Shopify CDN sources and alt text, pairs, pull quotes, entities, malformed markup (unclosed raw-text elements, tags cut off at the end, stray characters inside tags), implied `p` and `li` end tags |
| Unit | `tests/unit/blog-content.test.ts` | Paths, description truncation, SEO meta fallbacks |
| Unit | `tests/unit/blog-routes.test.ts` | Loaders: empty blog, 404 for missing blog/article, no hardcoded language; `meta` |
| Unit | `tests/unit/blog-drafts.test.ts` | Draft and slot rules, links to existing routes, the 14 versioned articles, domain/argument checks |
| Unit | `tests/unit/blog-article-sync.test.ts` | Body generation, slot positions, manifest, changed fields, create/update inputs without publication fields, the sync plan |
| Unit | `tests/unit/blog-image-files.test.ts` | Image type detection, folder scan (missing, invalid, unexpected), unknown-handle grouping, Shopify file names, the checklist being up to date |
| Unit | `tests/unit/sync-blog-articles.test.ts` | `blog:sync` against a fake Shopify: no request before validation, dry run never writes, creates unpublished, updates only managed fields, skips unmanaged, token never printed, userErrors exit 1, scope, token and blog stops |
| Unit | `tests/unit/upload-blog-images.test.ts` | `blog:images` against a fake Shopify: dry run uploads nothing, invalid files and missing scopes or articles stop a write, upload → READY → manifest → article update, reuse of READY files, waiting for UPLOADED/PROCESSING files, FAILED files and the poll limit stop without duplicates, missing slots listed by article, unknown-handle files grouped; the fake rejects `node` fields outside a fragment, as Shopify does |
| Component | `tests/components/shared/SafeHtml.test.tsx`, `tests/components/blog/ArticleCard.test.tsx` | Safe rendering in the DOM, hydration without errors for blocks inside a paragraph, layout classes, hidden placeholders, lazy images; card placeholder, byline (localized date) and tags |
| Component | `tests/components/blog/BlogPages.test.tsx` | Route pages: article (featured image or placeholder, safe body, tags footer only with tags, back link), blog listing and blogs index (cards, empty states, no empty state past the first page) |
| E2E | `tests/e2e/blog.spec.ts`, `tests/e2e/footer.spec.ts` | 404 for missing blog/article, blogs index, first listed blog → article (runs on mock.shop too, so CI covers the article page), Journal listing → article (skipped when the store has no Journal or no published article, e.g. mock.shop), no horizontal scroll at 375px, footer link |

The scripts are never run against Shopify by the tests.
