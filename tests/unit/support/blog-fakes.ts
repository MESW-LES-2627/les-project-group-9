import {Kind, parse, type FieldNode, type SelectionSetNode} from 'graphql';
import type {ShopifyArticle} from '../../../app/lib/blog/article-sync';
import type {ArticleDraft, ImageSlot} from '../../../app/lib/blog/drafts';
import {ADMIN_API_VERSION} from '../../../app/lib/admin-api-version';

/** A body slot with a valid prompt for its ratio. */
export function slot(overrides: Partial<ImageSlot> = {}): ImageSlot {
  const ratio = overrides.ratio ?? '16:9';
  return {
    id: '01',
    layout: 'content',
    ratio,
    subject: 'Subject',
    alt: 'Alt text',
    caption: null,
    prompt: `A still life. Aspect ratio: ${ratio}. No text, no logos, no watermark.`,
    ...overrides,
  };
}

export const heroSlot = (overrides: Partial<ImageSlot> = {}) =>
  slot({id: 'hero', layout: 'hero', ratio: '16:9', alt: 'Hero alt', ...overrides});

/** A valid draft with a hero slot and one body slot. */
export function draft(overrides: Partial<ArticleDraft> = {}): ArticleDraft {
  return {
    handle: 'sample-article',
    status: 'draft',
    title: 'Sample',
    excerpt: 'Short & sweet <summary>',
    author: 'Jeweliette',
    tags: ['Guides'],
    seo_title: 'Sample SEO title',
    seo_description: 'Sample SEO description',
    body_html: '<p>Body</p>\n<figure data-image-slot="01"></figure>',
    image_slots: [heroSlot(), slot()],
    review_notes: ['Check facts'],
    ...overrides,
  };
}

/** A Shopify article as the sync reads it. */
export function shopifyArticle(overrides: Partial<ShopifyArticle> = {}): ShopifyArticle {
  return {
    id: 'gid://shopify/Article/1',
    handle: 'sample-article',
    title: 'Sample',
    body: '<p>Old body</p>',
    summary: '<p>Old</p>',
    tags: ['Guides'],
    author: 'Jeweliette',
    image: null,
    isPublished: false,
    publishedAt: null,
    titleTag: 'Sample SEO title',
    descriptionTag: 'Sample SEO description',
    ...overrides,
  };
}

export const DOMAIN = 'jeweliette-test.myshopify.com';
export const CLIENT_SECRET = 'client-secret-value';
export const TOKEN = 'shpat_secret_token_value';
export const BLOG = {id: 'gid://shopify/Blog/7', title: 'Journal', handle: 'journal'};
export const STAGED_URL = 'https://shopify-staged-uploads.storage.example/upload?signature=secret-signature';
export const ENV = {
  PUBLIC_STORE_DOMAIN: DOMAIN,
  BLOG_PUBLISHER_CLIENT_ID: 'client-id',
  BLOG_PUBLISHER_CLIENT_SECRET: CLIENT_SECRET,
};

type ArticleNode = Record<string, unknown> & {handle: string};

export type FakeShop = {
  tokenStatus?: number;
  scopes?: string[];
  blogs?: Array<typeof BLOG>;
  articles?: ShopifyArticle[];
  graphqlErrors?: string[];
  createErrors?: (input: {handle: string}) => unknown[] | undefined;
  updateErrors?: (id: string) => unknown[] | undefined;
  /** Files already in Shopify Files (`status` defaults to READY; `url` is the URL once READY). */
  files?: Array<{id: string; url: string; status?: string; alt?: string}>;
  uploadStatus?: number;
  /** File statuses returned by successive polls. */
  pollStatuses?: string[];
};

/**
 * Like the real Admin API, rejects a `node(id:)` selection that asks for a
 * field outside an inline fragment (the `Node` interface only has `id`).
 */
function nodeFieldError(query: string): string | null {
  const find = (set: SelectionSetNode | undefined): FieldNode | undefined => {
    for (const selection of set?.selections ?? []) {
      if (selection.kind === Kind.FIELD && selection.name.value === 'node') return selection;
      const nested = 'selectionSet' in selection ? find(selection.selectionSet) : undefined;
      if (nested) return nested;
    }
    return undefined;
  };
  const operation = parse(query).definitions.find((definition) => definition.kind === Kind.OPERATION_DEFINITION);
  const node = operation && 'selectionSet' in operation ? find(operation.selectionSet) : undefined;
  const field = node?.selectionSet?.selections.find(
    (selection): selection is FieldNode => selection.kind === Kind.FIELD && !['id', '__typename'].includes(selection.name.value),
  );
  return field ? `Field '${field.name.value}' doesn't exist on type 'Node'` : null;
}

/** A fake Shopify (token endpoint, Admin GraphQL and the staged upload target) that records every call. */
export function fakeShopify(shop: FakeShop = {}) {
  const calls: Array<{url: string; body: string; headers: Record<string, string>; operation: string}> = [];
  const created: Array<Record<string, unknown>> = [];
  const updated: Array<{id: string; article: Record<string, unknown>}> = [];
  const fileCreates: Array<Record<string, unknown>> = [];
  const polls = [...(shop.pollStatuses ?? ['READY'])];
  const toNode = (article: ShopifyArticle): ArticleNode => ({
    ...article,
    author: article.author ? {name: article.author} : null,
    titleTag: article.titleTag === null ? null : {value: article.titleTag},
    descriptionTag: article.descriptionTag === null ? null : {value: article.descriptionTag},
  });

  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = typeof init?.body === 'string' ? init.body : init?.body ? '[form data]' : '';
    const operation = /(?:query|mutation)\s+(\w+)/.exec(body)?.[1] ?? '';
    calls.push({url, body, headers: (init?.headers ?? {}) as Record<string, string>, operation});

    if (url === `https://${DOMAIN}/admin/oauth/access_token`) {
      if (shop.tokenStatus && shop.tokenStatus !== 200) {
        return new Response('{"error":"shop_not_permitted"}', {status: shop.tokenStatus});
      }
      return Response.json({access_token: TOKEN, scope: 'write_content', expires_in: 86399});
    }
    if (url === STAGED_URL) {
      return new Response(null, {status: shop.uploadStatus ?? 201});
    }
    if (url !== `https://${DOMAIN}/admin/api/${ADMIN_API_VERSION}/graphql.json`) {
      return new Response('unexpected request', {status: 500});
    }
    if (shop.graphqlErrors) {
      return Response.json({errors: shop.graphqlErrors.map((message) => ({message}))});
    }
    const {query, variables} = JSON.parse(body) as {query: string; variables: Record<string, unknown>};
    const schemaError = nodeFieldError(query);
    if (schemaError) return Response.json({errors: [{message: schemaError}]});
    const data = (() => {
      switch (operation) {
        case 'AppScopes':
          return {currentAppInstallation: {accessScopes: (shop.scopes ?? ['write_content', 'write_files']).map((handle) => ({handle}))}};
        case 'BlogByHandle':
          return {blogs: {nodes: shop.blogs ?? [BLOG]}};
        case 'BlogArticles':
          return {blog: {articles: {nodes: (shop.articles ?? []).map(toNode), pageInfo: {hasNextPage: false, endCursor: null}}}};
        case 'BlogArticleCreate': {
          const article = variables.article as {handle: string} & Record<string, unknown>;
          created.push(article);
          const userErrors = shop.createErrors?.(article) ?? [];
          return {
            articleCreate: userErrors.length
              ? {article: null, userErrors}
              : {article: {id: `gid://shopify/Article/${100 + created.length}`, handle: article.handle, isPublished: false, publishedAt: null}, userErrors: []},
          };
        }
        case 'BlogArticleUpdate': {
          const id = variables.id as string;
          updated.push({id, article: variables.article as Record<string, unknown>});
          const existing = (shop.articles ?? []).find((article) => article.id === id);
          const userErrors = shop.updateErrors?.(id) ?? [];
          return {
            articleUpdate: userErrors.length
              ? {article: null, userErrors}
              : {article: {id, handle: existing?.handle, isPublished: existing?.isPublished ?? false, publishedAt: existing?.publishedAt ?? null}, userErrors: []},
          };
        }
        case 'BlogImageFiles':
          return {
            files: {
              nodes: (shop.files ?? []).map((file) => {
                const fileStatus = file.status ?? 'READY';
                return {
                  id: file.id,
                  fileStatus,
                  alt: file.alt ?? '',
                  image: fileStatus === 'READY' ? {url: file.url, width: 1600, height: 900} : null,
                  fileErrors: fileStatus === 'FAILED' ? [{code: 'UNKNOWN', message: 'processing failed'}] : [],
                };
              }),
            },
          };
        case 'BlogImageStagedUpload':
          return {stagedUploadsCreate: {stagedTargets: [{url: STAGED_URL, resourceUrl: 'https://staged.example/resource/1', parameters: [{name: 'key', value: 'k'}]}], userErrors: []}};
        case 'BlogImageFileCreate': {
          const files = variables.files as Array<Record<string, unknown>>;
          fileCreates.push(...files);
          return {fileCreate: {files: [{id: `gid://shopify/MediaImage/${fileCreates.length}`, fileStatus: 'UPLOADED'}], userErrors: []}};
        }
        case 'BlogImageFileStatus': {
          const status = polls.length > 1 ? polls.shift() : polls[0];
          const known = (shop.files ?? []).find((file) => file.id === variables.id);
          const filename = String(fileCreates[fileCreates.length - 1]?.filename ?? 'file.jpg');
          const url = known?.url ?? `https://cdn.shopify.com/s/files/1/0001/files/${filename}?v=1`;
          return {
            node: {
              id: variables.id,
              fileStatus: status,
              image: status === 'READY' ? {url, width: 1600, height: 900} : null,
              fileErrors: status === 'FAILED' ? [{code: 'UNKNOWN', message: 'processing failed'}] : [],
            },
          };
        }
        default:
          return null;
      }
    })();
    return data ? Response.json({data}) : new Response('unexpected operation', {status: 500});
  }) as typeof fetch;

  return {fetchImpl, calls, created, updated, fileCreates};
}
