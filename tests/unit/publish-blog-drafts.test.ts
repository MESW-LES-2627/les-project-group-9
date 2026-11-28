import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {ADMIN_API_VERSION} from '../../app/lib/admin-api-version';
import {publishBlogDrafts} from '../../scripts/publish-blog-drafts';

const DOMAIN = 'jeweliette-test.myshopify.com';
const CLIENT_SECRET = 'client-secret-value';
const TOKEN = 'shpat_secret_token_value';
const BLOG = {id: 'gid://shopify/Blog/7', title: 'Journal', handle: 'journal'};
const ENV = {
  PUBLIC_STORE_DOMAIN: DOMAIN,
  BLOG_PUBLISHER_CLIENT_ID: 'client-id',
  BLOG_PUBLISHER_CLIENT_SECRET: CLIENT_SECRET,
};

function writeDraft(dir: string, handle: string, imageUrl: string | null = null) {
  writeFileSync(
    join(dir, `${handle}.json`),
    JSON.stringify({
      handle,
      status: 'draft',
      title: `Title ${handle}`,
      excerpt: 'Excerpt',
      author: 'Jeweliette',
      tags: ['Guides'],
      seo_title: 'SEO title',
      seo_description: 'SEO description',
      body_html: '<p>Body</p>',
      image_url: imageUrl,
      image_alt: 'Alt',
      image_prompt: 'Prompt',
      review_notes: [],
    }),
  );
}

type FakeShop = {
  tokenStatus?: number;
  blogs?: Array<typeof BLOG>;
  existingHandles?: string[];
  createResult?: (input: {handle: string}) => unknown;
  graphqlErrors?: string[];
  scopes?: string[];
};

function fakeShopify(shop: FakeShop = {}) {
  const calls: Array<{url: string; body: string; headers: Record<string, string>}> = [];
  const created: Array<Record<string, unknown>> = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = String(init?.body ?? '');
    calls.push({url, body, headers: (init?.headers ?? {}) as Record<string, string>});

    if (url === `https://${DOMAIN}/admin/oauth/access_token`) {
      if (shop.tokenStatus && shop.tokenStatus !== 200) {
        return new Response('{"error":"shop_not_permitted"}', {status: shop.tokenStatus});
      }
      return Response.json({access_token: TOKEN, scope: 'write_content', expires_in: 86399});
    }
    if (url === `https://${DOMAIN}/admin/api/${ADMIN_API_VERSION}/graphql.json`) {
      if (shop.graphqlErrors) {
        return Response.json({errors: shop.graphqlErrors.map((message) => ({message}))});
      }
      const {query, variables} = JSON.parse(body) as {query: string; variables: Record<string, unknown>};
      if (query.includes('AppScopes')) {
        const scopes = shop.scopes ?? ['write_content'];
        return Response.json({data: {currentAppInstallation: {accessScopes: scopes.map((handle) => ({handle}))}}});
      }
      if (query.includes('BlogByHandle')) {
        return Response.json({data: {blogs: {nodes: shop.blogs ?? [BLOG]}}});
      }
      if (query.includes('BlogArticleHandles')) {
        return Response.json({
          data: {
            blog: {
              articles: {
                nodes: (shop.existingHandles ?? []).map((handle) => ({handle})),
                pageInfo: {hasNextPage: false, endCursor: null},
              },
            },
          },
        });
      }
      if (query.includes('articleCreate')) {
        const article = variables.article as {handle: string} & Record<string, unknown>;
        created.push(article);
        const result = shop.createResult?.(article) ?? {
          article: {id: `gid://shopify/Article/${created.length}`, handle: article.handle, isPublished: false},
          userErrors: [],
        };
        return Response.json({data: {articleCreate: result}});
      }
    }
    return new Response('unexpected request', {status: 500});
  }) as typeof fetch;
  return {fetchImpl, calls, created};
}

let dir: string;
let lines: string[];
const output = () => lines.join('\n');

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'journal-drafts-'));
  lines = [];
});
afterEach(() => {
  rmSync(dir, {recursive: true, force: true});
});

function run(argv: string[], fetchImpl: typeof fetch, env: Record<string, string | undefined> = ENV) {
  return publishBlogDrafts({argv, env, fetchImpl, draftsDir: dir, log: (line) => lines.push(line)});
}

describe('publishBlogDrafts', () => {
  it('rejects mock.shop and other non-myshopify domains before any request', async () => {
    writeDraft(dir, 'a');
    const shop = fakeShopify();
    for (const domain of ['mock.shop', 'https://x.myshopify.com', 'shop.example.com', undefined]) {
      expect(await run([], shop.fetchImpl, {...ENV, PUBLIC_STORE_DOMAIN: domain})).toBe(1);
    }
    expect(shop.calls).toEqual([]);
    expect(output()).toContain('*.myshopify.com');
  });

  it('stops when the publisher credentials are missing, without trying others', async () => {
    writeDraft(dir, 'a');
    const shop = fakeShopify();
    const code = await run([], shop.fetchImpl, {
      PUBLIC_STORE_DOMAIN: DOMAIN,
      PRIVATE_ADMIN_API_CLIENT_ID: 'ratings-id',
      PRIVATE_ADMIN_API_CLIENT_SECRET: 'ratings-secret',
    });
    expect(code).toBe(1);
    expect(shop.calls).toEqual([]);
    expect(output()).toContain('BLOG_PUBLISHER_CLIENT_ID, BLOG_PUBLISHER_CLIENT_SECRET');
  });

  it('stops on invalid drafts before any request', async () => {
    writeFileSync(join(dir, 'broken.json'), '{not json');
    const shop = fakeShopify();
    expect(await run([], shop.fetchImpl)).toBe(1);
    expect(shop.calls).toEqual([]);
    expect(output()).toContain('broken.json: not valid JSON');
  });

  it('dry run: reads the blog and existing handles, creates nothing, prints a safe summary', async () => {
    writeDraft(dir, 'new-one');
    writeDraft(dir, 'existing-one');
    writeDraft(dir, 'with-image', 'https://cdn.shopify.com/a.jpg');
    const shop = fakeShopify({existingHandles: ['existing-one']});

    expect(await run([], shop.fetchImpl)).toBe(0);

    expect(shop.created).toEqual([]);
    expect(shop.calls.some((call) => call.body.includes('articleCreate'))).toBe(false);
    const text = output();
    expect(text).toContain(`Store: ${DOMAIN}`);
    expect(text).toContain('Granted scopes: write_content');
    expect(text).toContain('Blog: Journal (journal)');
    expect(text).toContain('create  new-one (no image)');
    expect(text).toContain('skip    existing-one (already exists, left unchanged)');
    expect(text).toContain('create  with-image');
    expect(text).toContain('To create: 2');
    expect(text).toContain('Skipped (already exist): 1');
    expect(text).toContain('Without image (to create): 1');
    expect(text).toContain('Dry run: nothing was written');
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain(CLIENT_SECRET);
  });

  it('sends the token only as a header and requests it with the client credentials grant', async () => {
    writeDraft(dir, 'a');
    const shop = fakeShopify();
    await run([], shop.fetchImpl);
    const exchange = shop.calls[0];
    expect(new URLSearchParams(exchange.body).get('grant_type')).toBe('client_credentials');
    const graphql = shop.calls.filter((call) => call.url.endsWith('/graphql.json'));
    expect(graphql.length).toBeGreaterThan(0);
    for (const call of graphql) {
      expect(call.headers['X-Shopify-Access-Token']).toBe(TOKEN);
      expect(call.body).not.toContain(TOKEN);
    }
  });

  it('write: creates only missing drafts, unpublished, and never touches existing ones', async () => {
    writeDraft(dir, 'new-one');
    writeDraft(dir, 'existing-one');
    const shop = fakeShopify({existingHandles: ['existing-one']});

    expect(await run(['--write'], shop.fetchImpl)).toBe(0);

    expect(shop.created.map((article) => article.handle)).toEqual(['new-one']);
    expect(shop.created[0]).toMatchObject({blogId: BLOG.id, isPublished: false});
    expect(shop.created[0]).not.toHaveProperty('image');
    expect(shop.calls.some((call) => /\b(articleUpdate|articleDelete|blogCreate|blogUpdate|blogDelete|publishablePublish)\b/.test(call.body))).toBe(false);
    expect(output()).toContain('created new-one (unpublished, gid://shopify/Article/1)');
    expect(output()).not.toContain(TOKEN);
  });

  it('write: prints userErrors and exits non-zero', async () => {
    writeDraft(dir, 'a');
    writeDraft(dir, 'b');
    const shop = fakeShopify({
      createResult: (article) =>
        article.handle === 'a'
          ? {article: null, userErrors: [{field: ['article', 'handle'], message: 'Handle has already been taken', code: 'TAKEN'}]}
          : undefined,
    });

    expect(await run(['--write'], shop.fetchImpl)).toBe(1);

    expect(output()).toContain('FAILED  a');
    expect(output()).toContain('article.handle: Handle has already been taken (TAKEN)');
    expect(output()).toContain('Created: 1, failed: 1.');
  });

  it('write: flags an article Shopify reports as published', async () => {
    writeDraft(dir, 'a');
    const shop = fakeShopify({
      createResult: () => ({article: {id: 'gid://shopify/Article/9', handle: 'a', isPublished: true}, userErrors: []}),
    });
    expect(await run(['--write'], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('WARNING a');
  });

  it('stops clearly when the token exchange fails', async () => {
    writeDraft(dir, 'a');
    const shop = fakeShopify({tokenStatus: 400});
    expect(await run(['--write'], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('Token exchange failed (http_400)');
    expect(shop.calls).toHaveLength(1);
    expect(output()).not.toContain(CLIENT_SECRET);
  });

  it('stops when the journal blog does not exist (only an inexact match)', async () => {
    writeDraft(dir, 'a');
    const shop = fakeShopify({blogs: [{...BLOG, handle: 'journal-archive'}]});
    expect(await run(['--write'], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('Blog "journal" not found');
    expect(shop.created).toEqual([]);
  });

  it('stops on GraphQL errors such as a missing scope', async () => {
    writeDraft(dir, 'a');
    const shop = fakeShopify({graphqlErrors: ['Access denied for blogs field.']});
    expect(await run([], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('Access denied for blogs field.');
  });

  it('write: stops before any create when the app lacks write_content', async () => {
    writeDraft(dir, 'a');
    const shop = fakeShopify({scopes: ['read_content']});
    expect(await run(['--write'], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('lacks the write_content scope; nothing was created');
    expect(shop.created).toEqual([]);
  });

  it('dry run: warns when the app lacks write_content', async () => {
    writeDraft(dir, 'a');
    const shop = fakeShopify({scopes: ['read_content']});
    expect(await run([], shop.fetchImpl)).toBe(0);
    expect(output()).toContain('Warning: the app lacks the write_content scope');
  });

  it('rejects unknown arguments', async () => {
    const shop = fakeShopify();
    expect(await run(['--publish'], shop.fetchImpl)).toBe(1);
    expect(shop.calls).toEqual([]);
  });
});
