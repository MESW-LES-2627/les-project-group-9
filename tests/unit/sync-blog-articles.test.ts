import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {desiredArticle} from '../../app/lib/blog/article-sync';
import {EMPTY_MANIFEST} from '../../app/lib/blog/article-body';
import type {ArticleDraft} from '../../app/lib/blog/drafts';
import {syncBlogArticles} from '../../scripts/sync-blog-articles';
import {BLOG, CLIENT_SECRET, DOMAIN, draft, ENV, fakeShopify, shopifyArticle, TOKEN} from './support/blog-fakes';

let dir: string;
let imagesDir: string;
let lines: string[];
const output = () => lines.join('\n');

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'journal-sync-'));
  imagesDir = join(dir, 'images');
  mkdirSync(imagesDir);
  lines = [];
});
afterEach(() => {
  rmSync(dir, {recursive: true, force: true});
});

function writeDraft(item: ArticleDraft) {
  writeFileSync(join(dir, `${item.handle}.json`), JSON.stringify(item));
}

function run(argv: string[], fetchImpl: typeof fetch, env: Record<string, string | undefined> = ENV) {
  return syncBlogArticles({argv, env, fetchImpl, draftsDir: dir, imagesDir, log: (line) => lines.push(line)});
}

/** A Shopify article already in sync with the draft. */
const inSync = (item: ArticleDraft, overrides = {}) => {
  const desired = desiredArticle(item, EMPTY_MANIFEST);
  return shopifyArticle({handle: item.handle, title: item.title, body: desired.body, summary: desired.summary, ...overrides});
};

describe('syncBlogArticles', () => {
  it('rejects mock.shop and other non-myshopify domains before any request', async () => {
    writeDraft(draft());
    const shop = fakeShopify();
    for (const domain of ['mock.shop', 'https://x.myshopify.com', 'shop.example.com', undefined]) {
      expect(await run([], shop.fetchImpl, {...ENV, PUBLIC_STORE_DOMAIN: domain})).toBe(1);
    }
    expect(shop.calls).toEqual([]);
    expect(output()).toContain('*.myshopify.com');
  });

  it('stops when the publisher credentials are missing, without trying others', async () => {
    writeDraft(draft());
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

  it('stops on invalid drafts, a misnamed file or an invalid manifest before any request', async () => {
    const shop = fakeShopify();
    writeFileSync(join(dir, 'broken.json'), '{not json');
    expect(await run([], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('broken.json: not valid JSON');

    rmSync(join(dir, 'broken.json'));
    writeFileSync(join(dir, 'wrong-name.json'), JSON.stringify(draft()));
    expect(await run([], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('wrong-name.json: the file name must be <handle>.json');

    rmSync(join(dir, 'wrong-name.json'));
    writeDraft(draft());
    writeFileSync(join(imagesDir, 'manifest.json'), JSON.stringify({version: 1, files: {x: {url: 'https://evil.example/a.jpg'}}}));
    expect(await run([], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('Invalid manifest.json');
    expect(shop.calls).toEqual([]);
  });

  it('dry run: plans creates, updates and skips without writing, and prints a safe summary', async () => {
    const same = draft({handle: 'same'});
    writeDraft(draft());
    writeDraft(same);
    writeDraft(draft({handle: 'new-one'}));
    const shop = fakeShopify({
      articles: [
        shopifyArticle({titleTag: 'Old | Jeweliette', title: 'Old title', isPublished: true, publishedAt: '2026-11-01T00:00:00Z'}),
        inSync(same, {id: 'gid://shopify/Article/2'}),
        shopifyArticle({id: 'gid://shopify/Article/3', handle: 'manual-post'}),
      ],
    });

    expect(await run([], shop.fetchImpl)).toBe(0);

    expect(shop.calls.some((call) => /articleCreate|articleUpdate/.test(call.body))).toBe(false);
    const text = output();
    expect(text).toContain(`Store: ${DOMAIN}`);
    expect(text).toContain('Granted scopes: write_content, write_files');
    expect(text).toContain('Blog: Journal (journal)');
    expect(text).toContain('create     new-one (unpublished)');
    expect(text).toContain('update     sample-article (body, summary, seo; published, kept)');
    expect(text).toContain('unchanged  same');
    expect(text).toContain('sample-article: the Shopify title differs from the draft; titles are not updated');
    expect(text).toContain('Unmanaged articles in the blog (never touched): manual-post');
    expect(text).toContain('To create: 1');
    expect(text).toContain('To update: 1');
    expect(text).toContain('Skipped (unchanged): 1');
    expect(text).toContain('Skipped (unmanaged): 1');
    expect(text).toContain('Image slots without an uploaded image: 6');
    expect(text).toContain('Dry run: nothing was written');
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain(CLIENT_SECRET);
  });

  it('sends the token only as a header and requests it with the client credentials grant', async () => {
    writeDraft(draft());
    const shop = fakeShopify();
    await run([], shop.fetchImpl);
    expect(new URLSearchParams(shop.calls[0].body).get('grant_type')).toBe('client_credentials');
    for (const call of shop.calls.filter((c) => c.url.endsWith('/graphql.json'))) {
      expect(call.headers['X-Shopify-Access-Token']).toBe(TOKEN);
      expect(call.body).not.toContain(TOKEN);
    }
  });

  it('write: creates missing articles unpublished and updates only managed fields of managed articles', async () => {
    writeDraft(draft());
    writeDraft(draft({handle: 'new-one'}));
    const published = shopifyArticle({isPublished: true, publishedAt: '2026-11-01T00:00:00Z', titleTag: 'Old'});
    const shop = fakeShopify({articles: [published, shopifyArticle({id: 'gid://shopify/Article/3', handle: 'manual-post'})]});

    expect(await run(['--write'], shop.fetchImpl)).toBe(0);

    expect(shop.created.map((article) => article.handle)).toEqual(['new-one']);
    expect(shop.created[0]).toMatchObject({blogId: BLOG.id, isPublished: false});
    expect(shop.updated).toHaveLength(1);
    expect(shop.updated[0].id).toBe(published.id);
    expect(Object.keys(shop.updated[0].article).sort()).toEqual(['body', 'metafields', 'summary']);
    expect(JSON.stringify(shop.updated)).not.toMatch(/isPublished|publishDate|handle|"title"/);
    expect(shop.calls.some((call) => /\b(articleDelete|blogCreate|blogUpdate|blogDelete|publishablePublish|publishableUnpublish)\b/.test(call.body))).toBe(false);
    expect(output()).toContain('created new-one (unpublished, gid://shopify/Article/101)');
    expect(output()).toContain('updated sample-article (body, summary, seo; published, unchanged)');
    expect(output()).toContain('Done: 2, failed: 0.');
    expect(output()).not.toContain(TOKEN);
  });

  it('write: does nothing when everything is in sync', async () => {
    const item = draft();
    writeDraft(item);
    const shop = fakeShopify({articles: [inSync(item)]});
    expect(await run(['--write'], shop.fetchImpl)).toBe(0);
    expect(shop.created).toEqual([]);
    expect(shop.updated).toEqual([]);
    expect(output()).toContain('Nothing to change.');
  });

  it('write: prints userErrors and exits non-zero, continuing with the other articles', async () => {
    writeDraft(draft());
    writeDraft(draft({handle: 'new-one'}));
    const shop = fakeShopify({
      articles: [shopifyArticle()],
      createErrors: () => [{field: ['article', 'handle'], message: 'Handle has already been taken', code: 'TAKEN'}],
      updateErrors: () => [{field: ['article', 'body'], message: 'Body is invalid', code: 'INVALID'}],
    });

    expect(await run(['--write'], shop.fetchImpl)).toBe(1);

    expect(output()).toContain('FAILED  create new-one');
    expect(output()).toContain('article.handle: Handle has already been taken (TAKEN)');
    expect(output()).toContain('FAILED  update sample-article');
    expect(output()).toContain('article.body: Body is invalid (INVALID)');
    expect(output()).toContain('Done: 0, failed: 2.');
  });

  it('stops clearly when the token exchange fails', async () => {
    writeDraft(draft());
    const shop = fakeShopify({tokenStatus: 400});
    expect(await run(['--write'], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('Token exchange failed (http_400)');
    expect(shop.calls).toHaveLength(1);
    expect(output()).not.toContain(CLIENT_SECRET);
  });

  it('stops when the journal blog does not exist (only an inexact match)', async () => {
    writeDraft(draft());
    const shop = fakeShopify({blogs: [{...BLOG, handle: 'journal-archive'}]});
    expect(await run(['--write'], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('Blog "journal" not found');
    expect(shop.created).toEqual([]);
  });

  it('stops on GraphQL errors such as a missing scope', async () => {
    writeDraft(draft());
    const shop = fakeShopify({graphqlErrors: ['Access denied for blogs field.']});
    expect(await run([], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('Access denied for blogs field.');
  });

  it('write: stops before any change when the app lacks write_content; a dry run only warns', async () => {
    writeDraft(draft());
    const shop = fakeShopify({scopes: ['read_content']});
    expect(await run(['--write'], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('lacks the write_content scope(s); nothing was changed');
    expect(shop.created).toEqual([]);
    lines = [];
    expect(await run([], shop.fetchImpl)).toBe(0);
    expect(output()).toContain('Warning: the app lacks the write_content scope(s)');
  });

  it('rejects unknown arguments', async () => {
    const shop = fakeShopify();
    expect(await run(['--publish'], shop.fetchImpl)).toBe(1);
    expect(shop.calls).toEqual([]);
  });
});
