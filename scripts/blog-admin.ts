/**
 * Shared pieces of the US-044 Journal scripts (`blog:sync`, `blog:images`):
 * loading the local drafts and image manifest, and the article create/update
 * steps. The token exchange, Admin GraphQL calls and safe failures live in
 * `admin-script.ts` (re-exported here). See docs/blog.md.
 *
 * Imports carry `.ts` extensions because Node runs these files with type stripping.
 */
import {readdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  ADMIN_ARTICLE_CREATE_MUTATION,
  ADMIN_ARTICLE_UPDATE_MUTATION,
  ADMIN_BLOG_ARTICLES_QUERY,
  ADMIN_BLOG_BY_HANDLE_QUERY,
} from '../app/graphql/admin/BlogArticles.ts';
import {EMPTY_MANIFEST, validateManifest, type ImageManifest} from '../app/lib/blog/article-body.ts';
import {
  desiredArticle,
  toArticleCreateInput,
  toArticleUpdateInput,
  type ManagedField,
  type ShopifyArticle,
} from '../app/lib/blog/article-sync.ts';
import {duplicateHandles, validateDraft, type ArticleDraft} from '../app/lib/blog/drafts.ts';
import {JOURNAL_BLOG_HANDLE} from '../app/lib/blog/journal.ts';
import {
  logUserErrors,
  readAdminEnvironment,
  StopError,
  type AdminGraphql,
  type UserError,
} from './admin-script.ts';

export {
  checkScopes,
  connect,
  logUserErrors,
  parseMode,
  runScript,
  StopError,
  type AdminGraphql,
  type AdminSession,
} from './admin-script.ts';

const MAX_ARTICLE_PAGES = 40;

export const DEFAULT_DRAFTS_DIR = fileURLToPath(new URL('../content/blog/journal/', import.meta.url));
export const DEFAULT_IMAGES_DIR = join(DEFAULT_DRAFTS_DIR, 'images');
export const MANIFEST_FILE = 'manifest.json';

/** What every blog script receives, so tests can inject a fake Shopify and folders. */
export type ScriptDeps = {
  argv: string[];
  env: Record<string, string | undefined>;
  fetchImpl: typeof fetch;
  draftsDir: string;
  imagesDir: string;
  log: (line: string) => void;
};

/** The store domain and the publisher credentials (BLOG_PUBLISHER_* only), or a stop before any request. */
export function readEnvironment(env: Record<string, string | undefined>) {
  return readAdminEnvironment(env, {clientId: 'BLOG_PUBLISHER_CLIENT_ID', clientSecret: 'BLOG_PUBLISHER_CLIENT_SECRET'});
}

/** Reads and validates every `*.json` draft in the folder. */
export async function loadDrafts(dir: string): Promise<ArticleDraft[]> {
  let files: string[];
  try {
    files = (await readdir(dir)).filter((name) => name.endsWith('.json')).sort();
  } catch {
    throw new StopError(`Cannot read the drafts folder: ${dir}`);
  }
  if (files.length === 0) throw new StopError(`No drafts found in ${dir}`);

  const drafts: ArticleDraft[] = [];
  const problems: string[] = [];
  for (const file of files) {
    let raw: unknown;
    try {
      raw = JSON.parse(await readFile(join(dir, file), 'utf8'));
    } catch {
      problems.push(`${file}: not valid JSON`);
      continue;
    }
    const result = validateDraft(raw);
    if (!result.ok) {
      problems.push(...result.errors.map((error) => `${file}: ${error}`));
    } else if (`${result.draft.handle}.json` !== file) {
      problems.push(`${file}: the file name must be <handle>.json`);
    } else {
      drafts.push(result.draft);
    }
  }
  for (const handle of duplicateHandles(drafts)) {
    problems.push(`handle used by more than one draft: ${handle}`);
  }
  if (problems.length > 0) {
    throw new StopError(['Invalid drafts:', ...problems.map((p) => `  - ${p}`)].join('\n'));
  }
  return drafts;
}

/** The image manifest; empty when the file does not exist yet. */
export async function loadManifest(imagesDir: string): Promise<ImageManifest> {
  let text: string;
  try {
    text = await readFile(join(imagesDir, MANIFEST_FILE), 'utf8');
  } catch {
    return structuredClone(EMPTY_MANIFEST);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new StopError(`${MANIFEST_FILE} is not valid JSON.`);
  }
  const result = validateManifest(raw);
  if (!result.ok) throw new StopError([`Invalid ${MANIFEST_FILE}:`, ...result.errors.map((e) => `  - ${e}`)].join('\n'));
  return result.manifest;
}

/** Writes the manifest with sorted keys, so reruns produce stable diffs. */
export async function saveManifest(imagesDir: string, manifest: ImageManifest): Promise<void> {
  const files = Object.fromEntries(Object.entries(manifest.files).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(join(imagesDir, MANIFEST_FILE), `${JSON.stringify({version: 1, files}, null, 2)}\n`, 'utf8');
}

export type Blog = {id: string; title: string; handle: string};

/** The Journal blog (exact handle match), or a stop. The blog is never created or changed. */
export async function findJournal(adminGraphql: AdminGraphql, log: (line: string) => void): Promise<Blog> {
  const data = await adminGraphql<{blogs?: {nodes?: Blog[]}}>(ADMIN_BLOG_BY_HANDLE_QUERY, {
    query: `handle:${JOURNAL_BLOG_HANDLE}`,
  });
  // The search filter is not an exact match; compare the handle exactly.
  const blog = data.blogs?.nodes?.find((candidate) => candidate.handle === JOURNAL_BLOG_HANDLE);
  if (!blog) throw new StopError(`Blog "${JOURNAL_BLOG_HANDLE}" not found. It is never created by these scripts.`);
  log(`Blog: ${blog.title} (${blog.handle})`);
  return blog;
}

type ArticleNode = {
  id?: unknown;
  handle?: unknown;
  title?: unknown;
  body?: unknown;
  summary?: unknown;
  tags?: unknown;
  author?: {name?: unknown} | null;
  image?: {url?: unknown; altText?: unknown} | null;
  isPublished?: unknown;
  publishedAt?: unknown;
  titleTag?: {value?: unknown} | null;
  descriptionTag?: {value?: unknown} | null;
};

const textOrNull = (value: unknown) => (typeof value === 'string' ? value : null);

function toShopifyArticle(node: ArticleNode): ShopifyArticle | null {
  if (typeof node.id !== 'string' || typeof node.handle !== 'string' || typeof node.isPublished !== 'boolean') {
    return null;
  }
  return {
    id: node.id,
    handle: node.handle,
    title: textOrNull(node.title) ?? '',
    body: textOrNull(node.body) ?? '',
    summary: textOrNull(node.summary),
    tags: Array.isArray(node.tags) ? node.tags.filter((tag): tag is string => typeof tag === 'string') : [],
    author: textOrNull(node.author?.name),
    image: typeof node.image?.url === 'string' ? {url: node.image.url, altText: textOrNull(node.image.altText)} : null,
    isPublished: node.isPublished,
    publishedAt: textOrNull(node.publishedAt),
    titleTag: textOrNull(node.titleTag?.value),
    descriptionTag: textOrNull(node.descriptionTag?.value),
  };
}

/** Every article of the blog, published or not, with the managed fields. */
export async function listArticles(adminGraphql: AdminGraphql, blogId: string): Promise<ShopifyArticle[]> {
  const articles: ShopifyArticle[] = [];
  let after: string | null = null;
  for (let page = 0; page < MAX_ARTICLE_PAGES; page++) {
    type Page = {
      blog?: {articles?: {nodes?: ArticleNode[]; pageInfo?: {hasNextPage?: boolean; endCursor?: string | null}}} | null;
    };
    const data: Page = await adminGraphql<Page>(ADMIN_BLOG_ARTICLES_QUERY, {id: blogId, after});
    const connection = data.blog?.articles;
    if (!connection?.nodes) throw new StopError("Could not list the blog's articles.");
    for (const node of connection.nodes) {
      const article = toShopifyArticle(node);
      if (!article) throw new StopError('Shopify returned an article without id, handle or published state.');
      articles.push(article);
    }
    if (!connection.pageInfo?.hasNextPage) return articles;
    after = connection.pageInfo.endCursor ?? null;
  }
  throw new StopError('The blog has too many articles to check; nothing was changed.');
}

type MutationArticle = {id?: string; handle?: string; isPublished?: boolean; publishedAt?: string | null} | null;

/** Creates one unpublished article. Returns false on any error. */
export async function createArticle(
  adminGraphql: AdminGraphql,
  draft: ArticleDraft,
  blogId: string,
  manifest: ImageManifest,
  log: (line: string) => void,
): Promise<boolean> {
  const data = await adminGraphql<{articleCreate?: {article?: MutationArticle; userErrors?: UserError[]}}>(
    ADMIN_ARTICLE_CREATE_MUTATION,
    {article: toArticleCreateInput(draft, blogId, manifest)},
  );
  const userErrors = data.articleCreate?.userErrors ?? [];
  const article = data.articleCreate?.article;
  if (userErrors.length > 0 || !article?.id) {
    log(`  FAILED  create ${draft.handle}`);
    logUserErrors(userErrors, log);
    return false;
  }
  if (article.isPublished !== false) {
    log(`  WARNING ${draft.handle} was created but Shopify reports it as published (${article.id}). Unpublish it in the Shopify admin.`);
    return false;
  }
  log(`  created ${article.handle ?? draft.handle} (unpublished, ${article.id})`);
  return true;
}

/**
 * Updates the changed managed fields of one article. The published state and
 * date are not sent; if Shopify reports them changed, the run fails loudly.
 */
export async function updateArticle(
  adminGraphql: AdminGraphql,
  draft: ArticleDraft,
  article: ShopifyArticle,
  fields: ManagedField[],
  manifest: ImageManifest,
  log: (line: string) => void,
): Promise<boolean> {
  const input = toArticleUpdateInput(desiredArticle(draft, manifest), fields);
  const data = await adminGraphql<{articleUpdate?: {article?: MutationArticle; userErrors?: UserError[]}}>(
    ADMIN_ARTICLE_UPDATE_MUTATION,
    {id: article.id, article: input},
  );
  const userErrors = data.articleUpdate?.userErrors ?? [];
  const updated = data.articleUpdate?.article;
  if (userErrors.length > 0 || !updated?.id) {
    log(`  FAILED  update ${draft.handle}`);
    logUserErrors(userErrors, log);
    return false;
  }
  if (updated.isPublished !== article.isPublished || (updated.publishedAt ?? null) !== article.publishedAt) {
    log(`  WARNING ${draft.handle}: Shopify reports a changed published state or date after the update. Check it in the Shopify admin.`);
    return false;
  }
  log(`  updated ${draft.handle} (${fields.join(', ')}; ${article.isPublished ? 'published' : 'unpublished'}, unchanged)`);
  return true;
}
