/**
 * US-044: creates the local Journal drafts (content/blog/journal/*.json) in
 * Shopify as UNPUBLISHED articles.
 *
 *   npm run blog:drafts              dry run (default): reads only, writes nothing
 *   npm run blog:drafts -- --write   creates the missing articles, unpublished
 *
 * Environment (shell variables, or `.env` through `--env-file-if-exists`; shell
 * values win): PUBLIC_STORE_DOMAIN (a `*.myshopify.com` domain),
 * BLOG_PUBLISHER_CLIENT_ID, BLOG_PUBLISHER_CLIENT_SECRET. The Dev Dashboard app
 * needs the `write_content` scope and must belong to the store's organization
 * (client credentials grant). The token is requested at run time, kept in
 * memory and never printed or written to disk.
 *
 * It never creates or changes the blog, and never updates, publishes or deletes
 * an article: existing handles are skipped. See docs/blog.md.
 *
 * Imports carry `.ts` extensions because Node runs this file with type stripping.
 */
import {readdir, readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {
  ADMIN_APP_SCOPES_QUERY,
  ADMIN_ARTICLE_CREATE_MUTATION,
  ADMIN_BLOG_ARTICLE_HANDLES_QUERY,
  ADMIN_BLOG_BY_HANDLE_QUERY,
} from '../app/graphql/admin/BlogArticles.ts';
import {ADMIN_API_VERSION} from '../app/lib/admin-api-version.ts';
import {
  duplicateHandles,
  isShopDomain,
  parseCliArgs,
  planDrafts,
  toArticleCreateInput,
  validateDraft,
  type ArticleDraft,
} from '../app/lib/blog/drafts.ts';
import {JOURNAL_BLOG_HANDLE} from '../app/lib/blog/journal.ts';
import {
  AdminTokenError,
  createAccessTokenProvider,
} from '../app/lib/ratings/admin-token.server.ts';
import {hasHtmlAttributes, listHtmlTags} from '../app/lib/safe-html.ts';

const REQUEST_TIMEOUT_MS = 15_000;
const MAX_ARTICLE_PAGES = 40;
const REQUIRED_SCOPE = 'write_content';

export const DEFAULT_DRAFTS_DIR = fileURLToPath(
  new URL('../content/blog/journal/', import.meta.url),
);

export type PublisherDeps = {
  argv: string[];
  env: Record<string, string | undefined>;
  fetchImpl: typeof fetch;
  draftsDir: string;
  log: (line: string) => void;
};

/** A failure that ends the run with a message that is safe to print. */
class StopError extends Error {}

type GraphqlResult<T> = {data?: T; errors?: Array<{message?: unknown}>};

async function loadDrafts(dir: string): Promise<ArticleDraft[]> {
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
    const result = validateDraft(raw, (html) => ({
      tags: listHtmlTags(html),
      hasAttributes: hasHtmlAttributes(html),
    }));
    if (result.ok) drafts.push(result.draft);
    else problems.push(...result.errors.map((error) => `${file}: ${error}`));
  }
  for (const handle of duplicateHandles(drafts)) {
    problems.push(`handle used by more than one draft: ${handle}`);
  }
  if (problems.length > 0) {
    throw new StopError(['Invalid drafts:', ...problems.map((p) => `  - ${p}`)].join('\n'));
  }
  return drafts;
}

function createAdminGraphql(domain: string, getToken: () => Promise<string>, fetchImpl: typeof fetch) {
  const endpoint = `https://${domain}/admin/api/${ADMIN_API_VERSION}/graphql.json`;
  return async function adminGraphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    const token = await getToken();
    let response: Response;
    try {
      response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Shopify-Access-Token': token,
        },
        body: JSON.stringify({query, variables}),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new StopError('Admin API request failed (network error or timeout).');
    }
    if (!response.ok) {
      throw new StopError(`Admin API request failed with HTTP ${response.status}.`);
    }
    const body = (await response.json().catch(() => null)) as GraphqlResult<T> | null;
    if (body?.errors?.length) {
      const messages = body.errors.map((error) =>
        typeof error.message === 'string' ? error.message : 'unknown error',
      );
      throw new StopError(['Admin API returned errors:', ...messages.map((m) => `  - ${m}`)].join('\n'));
    }
    if (!body?.data) throw new StopError('Admin API returned no data.');
    return body.data;
  };
}

type AdminGraphql = ReturnType<typeof createAdminGraphql>;
type Blog = {id: string; title: string; handle: string};

async function grantedScopes(adminGraphql: AdminGraphql): Promise<string[]> {
  const data = await adminGraphql<{
    currentAppInstallation?: {accessScopes?: Array<{handle?: unknown}>} | null;
  }>(ADMIN_APP_SCOPES_QUERY, {});
  return (data.currentAppInstallation?.accessScopes ?? [])
    .map((scope) => scope.handle)
    .filter((handle): handle is string => typeof handle === 'string')
    .sort();
}

async function findBlog(adminGraphql: AdminGraphql, handle: string): Promise<Blog | null> {
  const data = await adminGraphql<{blogs?: {nodes?: Blog[]}}>(ADMIN_BLOG_BY_HANDLE_QUERY, {
    query: `handle:${handle}`,
  });
  // The search filter is not an exact match; compare the handle exactly.
  return data.blogs?.nodes?.find((blog) => blog.handle === handle) ?? null;
}

async function listArticleHandles(adminGraphql: AdminGraphql, blogId: string): Promise<Set<string>> {
  const handles = new Set<string>();
  let after: string | null = null;
  for (let page = 0; page < MAX_ARTICLE_PAGES; page++) {
    type Page = {
      blog?: {
        articles?: {
          nodes?: Array<{handle?: unknown}>;
          pageInfo?: {hasNextPage?: boolean; endCursor?: string | null};
        };
      } | null;
    };
    const data: Page = await adminGraphql<Page>(ADMIN_BLOG_ARTICLE_HANDLES_QUERY, {id: blogId, after});
    const articles = data.blog?.articles;
    if (!articles?.nodes) throw new StopError('Could not list the blog\'s articles.');
    for (const node of articles.nodes) {
      if (typeof node.handle === 'string') handles.add(node.handle);
    }
    if (!articles.pageInfo?.hasNextPage) return handles;
    after = articles.pageInfo.endCursor ?? null;
  }
  throw new StopError('The blog has too many articles to check; nothing was created.');
}

type CreateResult = {
  articleCreate?: {
    article?: {id?: string; handle?: string; isPublished?: boolean} | null;
    userErrors?: Array<{field?: string[] | null; message?: string; code?: string | null}>;
  };
};

/** Runs the publisher and returns the process exit code. */
export async function publishBlogDrafts({argv, env, fetchImpl, draftsDir, log}: PublisherDeps): Promise<number> {
  try {
    const args = parseCliArgs(argv);
    if (!args.ok) throw new StopError(`${args.error}. Use --write to create drafts; the default is a dry run.`);
    const {write} = args.options;

    const domain = env.PUBLIC_STORE_DOMAIN?.trim().toLowerCase();
    if (!isShopDomain(domain)) {
      throw new StopError('PUBLIC_STORE_DOMAIN must be a bare *.myshopify.com domain (mock.shop and custom domains are rejected).');
    }
    const clientId = env.BLOG_PUBLISHER_CLIENT_ID?.trim();
    const clientSecret = env.BLOG_PUBLISHER_CLIENT_SECRET?.trim();
    const missing = [
      clientId ? null : 'BLOG_PUBLISHER_CLIENT_ID',
      clientSecret ? null : 'BLOG_PUBLISHER_CLIENT_SECRET',
    ].filter(Boolean);
    if (!clientId || !clientSecret) {
      throw new StopError(`Missing environment variables: ${missing.join(', ')}.`);
    }

    const drafts = await loadDrafts(draftsDir);

    log(`Mode: ${write ? 'WRITE (creates unpublished articles)' : 'dry run (no changes)'}`);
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
        `Token exchange failed (${code}). Check BLOG_PUBLISHER_CLIENT_ID/SECRET, that the app is installed on this store with write_content, and that app and store belong to the same organization. No other credentials are tried.`,
      );
    }
    log('Token exchange: OK');

    const adminGraphql = createAdminGraphql(domain, () => tokens.get(), fetchImpl);
    const scopes = await grantedScopes(adminGraphql);
    log(`Granted scopes: ${scopes.length > 0 ? scopes.join(', ') : '(none reported)'}`);
    const canWrite = scopes.includes(REQUIRED_SCOPE);
    if (!canWrite) {
      if (write) throw new StopError(`The app lacks the ${REQUIRED_SCOPE} scope; nothing was created.`);
      log(`Warning: the app lacks the ${REQUIRED_SCOPE} scope, so --write would stop.`);
    }

    const blog = await findBlog(adminGraphql, JOURNAL_BLOG_HANDLE);
    if (!blog) {
      throw new StopError(`Blog "${JOURNAL_BLOG_HANDLE}" not found. It is never created by this script.`);
    }
    log(`Blog: ${blog.title} (${blog.handle})`);

    const existing = await listArticleHandles(adminGraphql, blog.id);
    const plan = planDrafts(drafts, existing);
    const withoutImage = plan.create.filter((draft) => !draft.image_url);

    log('');
    log(`Drafts (${drafts.length}):`);
    for (const draft of drafts) {
      if (existing.has(draft.handle)) {
        log(`  skip    ${draft.handle} (already exists, left unchanged)`);
      } else {
        log(`  create  ${draft.handle}${draft.image_url ? '' : ' (no image)'}`);
      }
    }
    log('');
    log(`To create: ${plan.create.length}`);
    log(`Skipped (already exist): ${plan.skip.length}`);
    log(`Without image (to create): ${withoutImage.length}`);

    if (!write) {
      log('');
      log(`Dry run: nothing was written. Re-run with --write to create ${plan.create.length} unpublished article(s).`);
      return 0;
    }
    if (plan.create.length === 0) {
      log('Nothing to create.');
      return 0;
    }

    log('');
    let failures = 0;
    for (const draft of plan.create) {
      const data = await adminGraphql<CreateResult>(ADMIN_ARTICLE_CREATE_MUTATION, {
        article: toArticleCreateInput(draft, blog.id),
      });
      const userErrors = data.articleCreate?.userErrors ?? [];
      const article = data.articleCreate?.article;
      if (userErrors.length > 0 || !article?.id) {
        failures++;
        log(`  FAILED  ${draft.handle}`);
        for (const error of userErrors) {
          const field = error.field?.length ? error.field.join('.') : '-';
          log(`          ${field}: ${error.message ?? 'unknown error'}${error.code ? ` (${error.code})` : ''}`);
        }
        continue;
      }
      if (article.isPublished !== false) {
        failures++;
        log(`  WARNING ${draft.handle} was created but Shopify reports it as published (${article.id}). Unpublish it in the Shopify admin.`);
        continue;
      }
      log(`  created ${article.handle ?? draft.handle} (unpublished, ${article.id})`);
    }
    log('');
    log(`Created: ${plan.create.length - failures}, failed: ${failures}.`);
    return failures > 0 ? 1 : 0;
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

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const exitCode = await publishBlogDrafts({
    argv: process.argv.slice(2),
    env: process.env,
    fetchImpl: fetch,
    draftsDir: DEFAULT_DRAFTS_DIR,
    log: (line) => process.stdout.write(`${line}\n`),
  });
  process.exitCode = exitCode;
}
