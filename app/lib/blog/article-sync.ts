/**
 * Plans how the local Journal drafts are synced to Shopify (US-044): which
 * articles to create (unpublished), which managed fields of existing articles
 * to update, and which articles to leave alone. Pure; the Admin API calls live
 * in `scripts/blog-admin.ts`.
 *
 * Managed fields of an existing article: body, summary, tags, author, SEO
 * metafields and, once its hero image is uploaded, the featured image and its
 * alt text. Title, handle, published state and publication date are never
 * updated.
 */
import {
  buildArticleBody,
  escapeHtml,
  heroImage,
  slotsWithoutImage,
  type ImageManifest,
} from './article-body.ts';
import type {ArticleDraft} from './drafts.ts';

/** The fields of a Shopify article that the sync reads. */
export type ShopifyArticle = {
  id: string;
  handle: string;
  title: string;
  body: string;
  summary: string | null;
  tags: string[];
  author: string | null;
  image: {url: string; altText: string | null} | null;
  isPublished: boolean;
  publishedAt: string | null;
  titleTag: string | null;
  descriptionTag: string | null;
};

export type DesiredArticle = {
  body: string;
  summary: string;
  tags: string[];
  author: string;
  seoTitle: string;
  seoDescription: string;
  hero: {url: string; altText: string; filename: string} | null;
};

export type ManagedField = 'body' | 'summary' | 'tags' | 'author' | 'seo' | 'image';

export type SyncPlan = {
  create: ArticleDraft[];
  update: Array<{draft: ArticleDraft; article: ShopifyArticle; fields: ManagedField[]}>;
  unchanged: Array<{draft: ArticleDraft; article: ShopifyArticle}>;
  /** Articles in the blog with no local draft: never touched. */
  unmanaged: ShopifyArticle[];
  /** Managed articles whose Shopify title differs from the draft (titles are not updated). */
  titleDiffers: string[];
};

const SEO_METAFIELD_TYPE = 'single_line_text_field';

/** What a managed article should look like in Shopify. */
export function desiredArticle(draft: ArticleDraft, manifest: ImageManifest): DesiredArticle {
  return {
    body: buildArticleBody(draft, manifest),
    summary: `<p>${escapeHtml(draft.excerpt)}</p>`,
    tags: draft.tags,
    author: draft.author,
    seoTitle: draft.seo_title,
    seoDescription: draft.seo_description,
    hero: heroImage(draft, manifest),
  };
}

/** Whether a Shopify image URL is the uploaded file (Shopify may append a suffix to the name). */
export function imageMatchesFile(url: string, filename: string): boolean {
  let name: string;
  try {
    name = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '');
  } catch {
    return false;
  }
  const stem = filename.replace(/\.[a-z0-9]+$/i, '');
  return name.startsWith(stem);
}

/**
 * Shopify reformats stored HTML slightly (it adds a line break after `<li>`
 * when a list item starts with an element). Line-break whitespace between tags
 * is ignored when comparing; spaces between inline tags still count.
 */
export function normalizeBodyHtml(html: string): string {
  return html.replace(/>[ \t]*\r?\n\s*</g, '><').trim();
}

const sameTags = (a: string[], b: string[]) =>
  a.length === b.length && [...a].sort().join('\n') === [...b].sort().join('\n');

/** Managed fields whose Shopify value differs from the desired one. */
export function changedFields(article: ShopifyArticle, desired: DesiredArticle): ManagedField[] {
  const fields: ManagedField[] = [];
  if (normalizeBodyHtml(article.body) !== normalizeBodyHtml(desired.body)) fields.push('body');
  if ((article.summary ?? '') !== desired.summary) fields.push('summary');
  if (!sameTags(article.tags, desired.tags)) fields.push('tags');
  if (article.author !== desired.author) fields.push('author');
  if (article.titleTag !== desired.seoTitle || article.descriptionTag !== desired.seoDescription) {
    fields.push('seo');
  }
  // Without an uploaded hero image the featured image is left as it is.
  if (
    desired.hero &&
    (!article.image ||
      !imageMatchesFile(article.image.url, desired.hero.filename) ||
      article.image.altText !== desired.hero.altText)
  ) {
    fields.push('image');
  }
  return fields;
}

function seoMetafields(desired: DesiredArticle) {
  return [
    {namespace: 'global', key: 'title_tag', type: SEO_METAFIELD_TYPE, value: desired.seoTitle},
    {namespace: 'global', key: 'description_tag', type: SEO_METAFIELD_TYPE, value: desired.seoDescription},
  ];
}

/**
 * Admin API `ArticleCreateInput`: always unpublished. SEO fields use the
 * `global.title_tag` / `global.description_tag` metafields, where Shopify stores
 * a resource's search engine listing. Review fields and prompts are never sent.
 */
export function toArticleCreateInput(draft: ArticleDraft, blogId: string, manifest: ImageManifest) {
  const desired = desiredArticle(draft, manifest);
  return {
    blogId,
    handle: draft.handle,
    title: draft.title,
    author: {name: desired.author},
    summary: desired.summary,
    body: desired.body,
    tags: desired.tags,
    isPublished: false,
    ...(desired.hero ? {image: {url: desired.hero.url, altText: desired.hero.altText}} : {}),
    metafields: seoMetafields(desired),
  };
}

/**
 * Admin API `ArticleUpdateInput` with only the changed managed fields. It never
 * carries `isPublished`, `publishDate`, `handle`, `title` or `blogId`.
 */
export function toArticleUpdateInput(desired: DesiredArticle, fields: ManagedField[]) {
  return {
    ...(fields.includes('body') ? {body: desired.body} : {}),
    ...(fields.includes('summary') ? {summary: desired.summary} : {}),
    ...(fields.includes('tags') ? {tags: desired.tags} : {}),
    ...(fields.includes('author') ? {author: {name: desired.author}} : {}),
    ...(fields.includes('seo') ? {metafields: seoMetafields(desired)} : {}),
    ...(fields.includes('image') && desired.hero
      ? {image: {url: desired.hero.url, altText: desired.hero.altText}}
      : {}),
  };
}

/** Matches drafts to the blog's articles by handle. */
export function planSync(
  drafts: ArticleDraft[],
  articles: ShopifyArticle[],
  manifest: ImageManifest,
): SyncPlan {
  const byHandle = new Map(articles.map((article) => [article.handle, article]));
  const managed = new Set(drafts.map((draft) => draft.handle));
  const plan: SyncPlan = {
    create: [],
    update: [],
    unchanged: [],
    unmanaged: articles.filter((article) => !managed.has(article.handle)),
    titleDiffers: [],
  };
  for (const draft of drafts) {
    const article = byHandle.get(draft.handle);
    if (!article) {
      plan.create.push(draft);
      continue;
    }
    if (article.title !== draft.title) plan.titleDiffers.push(draft.handle);
    const fields = changedFields(article, desiredArticle(draft, manifest));
    if (fields.length > 0) plan.update.push({draft, article, fields});
    else plan.unchanged.push({draft, article});
  }
  return plan;
}

/** Number of image slots, across the drafts, that have no uploaded image. */
export function countSlotsWithoutImage(drafts: ArticleDraft[], manifest: ImageManifest): number {
  return drafts.reduce((total, draft) => total + slotsWithoutImage(draft, manifest).length, 0);
}
