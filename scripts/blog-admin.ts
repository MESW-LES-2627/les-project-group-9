/**
 * Shared pieces of the US-044 Journal scripts (`blog:sync`, `blog:images`):
 * loading the local drafts and image manifest, the client credentials token,
 * Admin GraphQL calls, and the article create/update steps. The token stays in
 * memory and is never printed. See docs/blog.md.
 *
 * Imports carry `.ts` extensions because Node runs these files with type stripping.
 */
import {readdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  ADMIN_APP_SCOPES_QUERY,
  ADMIN_ARTICLE_CREATE_MUTATION,
  ADMIN_ARTICLE_UPDATE_MUTATION,
  ADMIN_BLOG_ARTICLES_QUERY,
  ADMIN_BLOG_BY_HANDLE_QUERY,
} from '../app/graphql/admin/BlogArticles.ts';
import {ADMIN_API_VERSION} from '../app/lib/admin-api-version.ts';
import {EMPTY_MANIFEST, validateManifest, type ImageManifest} from '../app/lib/blog/article-body.ts';
import {
  desiredArticle,
  toArticleCreateInput,
  toArticleUpdateInput,
  type ManagedField,
  type ShopifyArticle,
} from '../app/lib/blog/article-sync.ts';
import {
  duplicateHandles,
  isShopDomain,
  parseCliArgs,
  validateDraft,
  type ArticleDraft,
} from '../app/lib/blog/drafts.ts';
import {JOURNAL_BLOG_HANDLE} from '../app/lib/blog/journal.ts';
import {AdminTokenError, createAccessTokenProvider} from '../app/lib/ratings/admin-token.server.ts';

const REQUEST_TIMEOUT_MS = 30_000;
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

/** A failure that ends the run with a message that is safe to print. */
export class StopError extends Error {}

/** Runs a script body and turns failures into an exit code and a safe message. */
export async function runScript(log: (line: string) => void, body: () => Promise<number>): Promise<number> {
  try {
    return await body();
  } catch (error) {
    if (error instanceof StopError) {
      log(`Stopped: ${error.message}`);
      return 1;
    }
    // Unexpected errors: print the type only, in case a message holds request data.
    log(`Stopped: unexpected ${error instanceof Error ? error.name : 'error'}.`);
    return 1;
  }
}

/** `--write` or the default dry run. */
export function parseMode(argv: string[]): boolean {
  const args = parseCliArgs(argv);
  if (!args.ok) throw new StopError(`${args.error}. Use --write to make changes; the default is a dry run.`);
  return args.options.write;
}

/** The store domain and publisher credentials, or a stop before any request. */
export function readEnvironment(env: Record<string, string | undefined>) {
  const domain = env.PUBLIC_STORE_DOMAIN?.trim().toLowerCase();
  if (!isShopDomain(domain)) {
    throw new StopError('PUBLIC_STORE_DOMAIN must be a bare *.myshopify.com domain (mock.shop and custom domains are rejected).');
  }
  const clientId = env.BLOG_PUBLISHER_CLIENT_ID?.trim();
  const clientSecret = env.BLOG_PUBLISHER_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    const missing = [clientId ? null : 'BLOG_PUBLISHER_CLIENT_ID', clientSecret ? null : 'BLOG_PUBLISHER_CLIENT_SECRET'];
    throw new StopError(`Missing environment variables: ${missing.filter(Boolean).join(', ')}.`);
  }
  return {domain, clientId, clientSecret};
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

type GraphqlResult<T> = {data?: T; errors?: Array<{message?: unknown}>};
export type AdminGraphql = <T>(query: string, variables: Record<string, unknown>) => Promise<T>;

/** A connected session: the GraphQL caller and the granted scopes. */
export type AdminSession = {adminGraphql: AdminGraphql; scopes: string[]};

/**
 * Exchanges the publisher credentials for a token (client credentials grant),
 * then reads the granted scopes. Only BLOG_PUBLISHER_* credentials are used.
 */
export async function connect(
  {domain, clientId, clientSecret}: ReturnType<typeof readEnvironment>,
  fetchImpl: typeof fetch,
  log: (line: string) => void,
): Promise<AdminSession> {
  log(`Store: ${domain}`);
  log(`Admin API version: ${ADMIN_API_VERSION}`);
  // A private cache: this run's token is never shared or persisted.
  const tokens = createAccessTokenProvider({
    domain,
    credentials: {kind: 'client_credentials', clientId, clientSecret},
    fetchImpl,
    cache: new Map(),
  });
  try {
    await tokens.get();
  } catch (error) {
    const code = error instanceof AdminTokenError ? error.code : 'unknown';
    throw new StopError(
      `Token exchange failed (${code}). Check BLOG_PUBLISHER_CLIENT_ID/SECRET, that the app is installed on this store, and that app and store belong to the same organization. No other credentials are tried.`,
    );
  }
  log('Token exchange: OK');

  const endpoint = `https://${domain}/admin/api/${ADMIN_API_VERSION}/graphql.json`;
  const adminGraphql: AdminGraphql = async <T,>(query: string, variables: Record<string, unknown>) => {
    const token = await tokens.get();
    let response: Response;
    try {
      response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-Shopify-Access-Token': token},
        body: JSON.stringify({query, variables}),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new StopError('Admin API request failed (network error or timeout).');
    }
    if (!response.ok) throw new StopError(`Admin API request failed with HTTP ${response.status}.`);
    const body = (await response.json().catch(() => null)) as GraphqlResult<T> | null;
    if (body?.errors?.length) {
      const messages = body.errors.map((error) => (typeof error.message === 'string' ? error.message : 'unknown error'));
      throw new StopError(['Admin API returned errors:', ...messages.map((m) => `  - ${m}`)].join('\n'));
    }
    if (!body?.data) throw new StopError('Admin API returned no data.');
    return body.data;
  };

  const data = await adminGraphql<{currentAppInstallation?: {accessScopes?: Array<{handle?: unknown}>} | null}>(
    ADMIN_APP_SCOPES_QUERY,
    {},
  );
  const scopes = (data.currentAppInstallation?.accessScopes ?? [])
    .map((scope) => scope.handle)
    .filter((handle): handle is string => typeof handle === 'string')
    .sort();
  log(`Granted scopes: ${scopes.length > 0 ? scopes.join(', ') : '(none reported)'}`);
  return {adminGraphql, scopes};
}

/** Missing scopes stop a write run; a dry run only warns. Returns whether all are granted. */
export function checkScopes(scopes: string[], required: string[], write: boolean, log: (line: string) => void): boolean {
  const missing = required.filter((scope) => !scopes.includes(scope));
  if (missing.length === 0) return true;
  if (write) throw new StopError(`The app lacks the ${missing.join(', ')} scope(s); nothing was changed.`);
  log(`Warning: the app lacks the ${missing.join(', ')} scope(s), so --write would stop.`);
  return false;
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

type UserError = {field?: string[] | null; message?: string; code?: string | null};
type MutationArticle = {id?: string; handle?: string; isPublished?: boolean; publishedAt?: string | null} | null;

/** Prints Shopify userErrors without request data. */
export function logUserErrors(errors: UserError[], log: (line: string) => void): void {
  for (const error of errors) {
    const field = error.field?.length ? error.field.join('.') : '-';
    log(`          ${field}: ${error.message ?? 'unknown error'}${error.code ? ` (${error.code})` : ''}`);
  }
}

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
