/**
 * Local Journal article drafts (`content/blog/journal/*.json`) and the rules for
 * turning them into unpublished Shopify articles (US-044). Pure functions used by
 * `scripts/publish-blog-drafts.ts`; no imports, so Node's type stripping can load
 * this file directly.
 */

export type ArticleDraft = {
  handle: string;
  status: 'draft';
  title: string;
  excerpt: string;
  author: string;
  tags: string[];
  body_html: string;
  seo_title: string;
  seo_description: string;
  /** Public https URL of the featured image, or null when none exists yet. */
  image_url: string | null;
  image_alt: string;
  /** Prompt for an image model; never sent to Shopify. */
  image_prompt: string;
  /** Notes for the reviewer; never sent to Shopify. */
  review_notes: string[];
};

/** Elements a draft body may use: simple semantic text markup without attributes. */
export const DRAFT_BODY_TAGS = [
  'p',
  'h2',
  'h3',
  'ul',
  'ol',
  'li',
  'strong',
  'em',
  'blockquote',
] as const;

export const SEO_TITLE_MAX = 70;
export const SEO_DESCRIPTION_MAX = 160;

const HANDLE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SHOP_DOMAIN = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;

/** What `lib/safe-html.ts` reports about a body; injected to keep this file import-free. */
export type BodyInspector = (html: string) => {
  tags: string[];
  hasAttributes: boolean;
};

export type DraftValidation =
  | {ok: true; draft: ArticleDraft}
  | {ok: false; errors: string[]};

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** Checks one parsed JSON draft. Error messages name fields, never values. */
export function validateDraft(
  raw: unknown,
  inspectBody: BodyInspector,
): DraftValidation {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return {ok: false, errors: ['draft must be a JSON object']};
  }
  const draft = raw as Record<string, unknown>;
  const errors: string[] = [];

  if (!isText(draft.handle) || !HANDLE.test(draft.handle)) {
    errors.push('handle must be lower-case words separated by hyphens');
  }
  if (draft.status !== 'draft') errors.push('status must be "draft"');
  for (const field of ['title', 'excerpt', 'author', 'image_alt', 'image_prompt']) {
    if (!isText(draft[field])) errors.push(`${field} is required`);
  }
  if (!isText(draft.seo_title) || draft.seo_title.length > SEO_TITLE_MAX) {
    errors.push(`seo_title is required (at most ${SEO_TITLE_MAX} characters)`);
  }
  if (
    !isText(draft.seo_description) ||
    draft.seo_description.length > SEO_DESCRIPTION_MAX
  ) {
    errors.push(
      `seo_description is required (at most ${SEO_DESCRIPTION_MAX} characters)`,
    );
  }
  if (
    !Array.isArray(draft.tags) ||
    draft.tags.length === 0 ||
    !draft.tags.every(isText)
  ) {
    errors.push('tags must be a non-empty list of text');
  }
  if (!Array.isArray(draft.review_notes) || !draft.review_notes.every(isText)) {
    errors.push('review_notes must be a list of text');
  }
  if (draft.image_url !== null && !(isText(draft.image_url) && /^https:\/\/\S+$/.test(draft.image_url))) {
    errors.push('image_url must be null or an https URL');
  }
  if (!isText(draft.body_html)) {
    errors.push('body_html is required');
  } else {
    const {tags, hasAttributes} = inspectBody(draft.body_html);
    const allowed: readonly string[] = DRAFT_BODY_TAGS;
    const extra = tags.filter((tag) => !allowed.includes(tag));
    if (extra.length > 0) {
      errors.push(`body_html uses elements outside the allow list: ${extra.join(', ')}`);
    }
    if (hasAttributes) errors.push('body_html must not use attributes');
  }

  return errors.length > 0 ? {ok: false, errors} : {ok: true, draft: raw as ArticleDraft};
}

/** Handles used by more than one draft. */
export function duplicateHandles(drafts: ArticleDraft[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const {handle} of drafts) {
    if (seen.has(handle)) duplicates.add(handle);
    seen.add(handle);
  }
  return [...duplicates];
}

/** Accepts only a bare `*.myshopify.com` domain (no scheme, path or mock.shop). */
export function isShopDomain(value: string | undefined): value is string {
  return typeof value === 'string' && SHOP_DOMAIN.test(value);
}

export type CliOptions = {write: boolean};

/** `--write` enables mutations; `--dry-run` (the default) is accepted explicitly. */
export function parseCliArgs(
  argv: string[],
): {ok: true; options: CliOptions} | {ok: false; error: string} {
  let write = false;
  for (const arg of argv) {
    if (arg === '--write') write = true;
    else if (arg !== '--dry-run') return {ok: false, error: `unknown argument: ${arg}`};
  }
  if (write && argv.includes('--dry-run')) {
    return {ok: false, error: '--write and --dry-run cannot be combined'};
  }
  return {ok: true, options: {write}};
}

export type DraftPlan = {create: ArticleDraft[]; skip: ArticleDraft[]};

/** Drafts whose handle already exists in the blog are skipped, never updated. */
export function planDrafts(
  drafts: ArticleDraft[],
  existingHandles: ReadonlySet<string>,
): DraftPlan {
  return {
    create: drafts.filter((draft) => !existingHandles.has(draft.handle)),
    skip: drafts.filter((draft) => existingHandles.has(draft.handle)),
  };
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Admin API `ArticleCreateInput` for a draft: always unpublished. SEO fields use
 * the `global.title_tag` / `global.description_tag` metafields, where Shopify
 * stores a resource's search engine listing. Review fields are never sent.
 */
export function toArticleCreateInput(draft: ArticleDraft, blogId: string) {
  return {
    blogId,
    handle: draft.handle,
    title: draft.title,
    author: {name: draft.author},
    summary: `<p>${escapeHtml(draft.excerpt)}</p>`,
    body: draft.body_html,
    tags: draft.tags,
    isPublished: false,
    ...(draft.image_url
      ? {image: {url: draft.image_url, altText: draft.image_alt}}
      : {}),
    metafields: [
      {
        namespace: 'global',
        key: 'title_tag',
        type: 'single_line_text_field',
        value: draft.seo_title,
      },
      {
        namespace: 'global',
        key: 'description_tag',
        type: 'single_line_text_field',
        value: draft.seo_description,
      },
    ],
  };
}
