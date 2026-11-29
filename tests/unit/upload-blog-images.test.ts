import {createHash} from 'node:crypto';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {desiredArticle} from '../../app/lib/blog/article-sync';
import {EMPTY_MANIFEST} from '../../app/lib/blog/article-body';
import {shopifyFilename} from '../../app/lib/blog/image-files';
import {uploadBlogImages} from '../../scripts/upload-blog-images';
import {CLIENT_SECRET, draft, ENV, fakeShopify, shopifyArticle, STAGED_URL, TOKEN} from './support/blog-fakes';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
/** The Shopify file name the script derives for a JPEG slot file holding `JPEG`. */
const shopifyName = (stem: string) => shopifyFilename(stem, createHash('sha256').update(JPEG).digest('hex').slice(0, 16), 'jpg');
const cdnUrl = (filename: string) => `https://cdn.shopify.com/s/files/1/files/${filename}?v=3`;

let dir: string;
let imagesDir: string;
let lines: string[];
const output = () => lines.join('\n');

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'journal-images-'));
  imagesDir = join(dir, 'images');
  mkdirSync(imagesDir);
  lines = [];
  const item = draft();
  writeFileSync(join(dir, `${item.handle}.json`), JSON.stringify(item));
});
afterEach(() => {
  rmSync(dir, {recursive: true, force: true});
});

const article = () => {
  const desired = desiredArticle(draft(), EMPTY_MANIFEST);
  return shopifyArticle({body: desired.body, summary: desired.summary, isPublished: true, publishedAt: '2026-11-01T00:00:00Z'});
};

function run(argv: string[], fetchImpl: typeof fetch) {
  return uploadBlogImages({argv, env: ENV, fetchImpl, draftsDir: dir, imagesDir, log: (line) => lines.push(line), sleep: async () => {}});
}

const manifest = () => JSON.parse(readFileSync(join(imagesDir, 'manifest.json'), 'utf8')) as {files: Record<string, {filename: string; url: string}>};

describe('uploadBlogImages', () => {
  it('dry run with no images: reports every slot missing, checks Shopify read-only, uploads nothing', async () => {
    writeFileSync(join(imagesDir, 'README.md'), '# checklist');
    const shop = fakeShopify({articles: [article()]});

    expect(await run([], shop.fetchImpl)).toBe(0);

    expect(output()).toContain('Slots: 2, images found: 0, missing: 2, invalid: 0, unexpected files: 0');
    expect(output()).toContain('Granted scopes: write_content, write_files');
    expect(output()).toContain('To upload: 0');
    expect(output()).toContain('Dry run: nothing was uploaded or changed.');
    expect(shop.calls.map((call) => call.operation).filter(Boolean)).toEqual(['AppScopes', 'BlogByHandle', 'BlogArticles']);
    expect(output()).not.toContain(TOKEN);
  });

  it('dry run: lists every missing slot file by article and groups files of unknown handles apart', async () => {
    writeFileSync(join(imagesDir, 'sample-article--hero.jpg'), JPEG);
    for (const name of ['caring-for-your-jewelry--hero.jpg', 'caring-for-your-jewelry--01.jpg', 'sample-article--09.jpg']) {
      writeFileSync(join(imagesDir, name), JPEG);
    }
    const shop = fakeShopify({articles: [article()]});

    expect(await run([], shop.fetchImpl)).toBe(0);

    expect(output()).toContain('Missing images (1), by article');
    expect(output()).toMatch(/sample-article \("Sample"\): 1 missing\n\s+sample-article--01\.jpg/);
    expect(output()).toContain('Unexpected files for "caring-for-your-jewelry" (2): this handle does not match any current article');
    expect(output()).toMatch(/caring-for-your-jewelry--01\.jpg\n\s+caring-for-your-jewelry--hero\.jpg/);
    expect(output()).toContain('unexpected  sample-article--09.jpg (not a slot file name; ignored)');
    expect(output()).not.toContain('unexpected  caring-for-your-jewelry');
  });

  it('dry run: says whether an existing Shopify file is reused, waited for or failed', async () => {
    writeFileSync(join(imagesDir, 'sample-article--hero.jpg'), JPEG);
    writeFileSync(join(imagesDir, 'sample-article--01.jpg'), JPEG);
    const hero = shopifyName('sample-article--hero');
    const body = shopifyName('sample-article--01');
    let shop = fakeShopify({
      articles: [article()],
      files: [
        {id: 'gid://shopify/MediaImage/1', url: cdnUrl(hero)},
        {id: 'gid://shopify/MediaImage/2', url: cdnUrl(body), status: 'PROCESSING', alt: 'Alt text'},
      ],
    });
    expect(await run([], shop.fetchImpl)).toBe(0);
    expect(output()).toContain(`reuse       ${hero} (already in Shopify Files, READY)`);
    expect(output()).toContain(`wait        ${body} (already in Shopify Files, PROCESSING; a write run waits for it)`);

    lines = [];
    shop = fakeShopify({articles: [article()], files: [{id: 'gid://shopify/MediaImage/2', url: cdnUrl(body), status: 'FAILED', alt: 'Alt text'}]});
    expect(await run([], shop.fetchImpl)).toBe(0);
    expect(output()).toContain(`failed      ${body} (in Shopify Files with status FAILED: UNKNOWN: processing failed; a write run stops here)`);
    expect(shop.fileCreates).toEqual([]);
  });

  it('dry run: lists new, invalid and unexpected files and whether Shopify already has a file', async () => {
    writeFileSync(join(imagesDir, 'sample-article--hero.jpg'), JPEG);
    writeFileSync(join(imagesDir, 'sample-article--01.png'), JPEG);
    writeFileSync(join(imagesDir, 'notes.txt'), 'x');
    const shop = fakeShopify({articles: [article()]});

    expect(await run([], shop.fetchImpl)).toBe(0);

    expect(output()).toMatch(/new\s+sample-article--hero\.jpg → sample-article--hero-[0-9a-f]{8}\.jpg/);
    expect(output()).toContain('invalid     sample-article--01.png: content does not match the extension');
    expect(output()).toContain('unexpected  notes.txt');
    expect(output()).toMatch(/upload\s+sample-article--hero-[0-9a-f]{8}\.jpg/);
    expect(shop.fileCreates).toEqual([]);
    expect(shop.updated).toEqual([]);
  });

  it('write: stops before uploading when a file is invalid or the scopes are missing', async () => {
    writeFileSync(join(imagesDir, 'sample-article--hero.jpg'), Buffer.alloc(0));
    let shop = fakeShopify({articles: [article()]});
    expect(await run(['--write'], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('Fix or remove the invalid files first');
    expect(shop.calls).toEqual([]);

    writeFileSync(join(imagesDir, 'sample-article--hero.jpg'), JPEG);
    shop = fakeShopify({articles: [article()], scopes: ['write_content']});
    expect(await run(['--write'], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('lacks the write_files scope(s)');
    expect(shop.fileCreates).toEqual([]);
  });

  it('write: stops when the article does not exist in Shopify yet', async () => {
    writeFileSync(join(imagesDir, 'sample-article--hero.jpg'), JPEG);
    const shop = fakeShopify({articles: []});
    expect(await run(['--write'], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('Run npm run blog:sync first. Nothing was uploaded.');
  });

  it('write: uploads, waits until READY, records the manifest and places the images', async () => {
    writeFileSync(join(imagesDir, 'sample-article--hero.jpg'), JPEG);
    writeFileSync(join(imagesDir, 'sample-article--01.jpg'), JPEG);
    const shop = fakeShopify({articles: [article()], pollStatuses: ['PROCESSING', 'READY']});

    expect(await run(['--write'], shop.fetchImpl)).toBe(0);

    // Regression: polling goes through node(id:), where fileStatus must sit in a File fragment.
    expect(shop.calls.filter((call) => call.operation === 'BlogImageFileStatus').length).toBeGreaterThanOrEqual(2);
    expect(output()).not.toContain("doesn't exist on type 'Node'");
    expect(shop.fileCreates).toHaveLength(2);
    expect(shop.fileCreates[0]).toMatchObject({
      originalSource: 'https://staged.example/resource/1',
      contentType: 'IMAGE',
      duplicateResolutionMode: 'RAISE_ERROR',
      alt: 'Hero alt',
      filename: expect.stringMatching(/^sample-article--hero-[0-9a-f]{8}\.jpg$/),
    });
    expect(shop.calls.filter((call) => call.url === STAGED_URL)).toHaveLength(2);
    const files = manifest().files;
    expect(Object.keys(files)).toEqual(['sample-article--01', 'sample-article--hero']);
    expect(files['sample-article--hero'].url).toMatch(/^https:\/\/cdn\.shopify\.com\//);

    expect(shop.updated).toHaveLength(1);
    const update = shop.updated[0].article as {body: string; image: {url: string; altText: string}};
    expect(update.body).toContain(`<img src="${files['sample-article--01'].url}" alt="Alt text"`);
    expect(update.image).toEqual({url: files['sample-article--hero'].url, altText: 'Hero alt'});
    expect(JSON.stringify(update)).not.toMatch(/isPublished|publishDate/);
    expect(output()).toContain('updated sample-article (body, image; published, unchanged)');
    expect(output()).not.toContain('secret-signature');
    expect(output()).not.toContain(CLIENT_SECRET);
  });

  it('write: reuses a file already in Shopify instead of uploading it twice', async () => {
    writeFileSync(join(imagesDir, 'sample-article--01.jpg'), JPEG);
    const dry = fakeShopify({articles: [article()]});
    await run([], dry.fetchImpl);
    const filename = /sample-article--01-[0-9a-f]{8}\.jpg/.exec(output())?.[0] ?? '';
    const shop = fakeShopify({
      articles: [article()],
      files: [{id: 'gid://shopify/MediaImage/9', url: `https://cdn.shopify.com/s/files/1/files/${filename}?v=3`}],
    });

    expect(await run(['--write'], shop.fetchImpl)).toBe(0);

    expect(shop.fileCreates).toEqual([]);
    expect(shop.calls.some((call) => call.url === STAGED_URL)).toBe(false);
    expect(manifest().files['sample-article--01'].filename).toBe(filename);
    expect(output()).toContain(`reused      ${filename} (gid://shopify/MediaImage/9)`);
  });

  it('write: reuses the hero, then uploads and polls the next image (regression for the Node fileStatus error)', async () => {
    writeFileSync(join(imagesDir, 'sample-article--hero.jpg'), JPEG);
    writeFileSync(join(imagesDir, 'sample-article--01.jpg'), JPEG);
    const hero = shopifyName('sample-article--hero');
    const shop = fakeShopify({
      articles: [article()],
      files: [{id: 'gid://shopify/MediaImage/50', url: cdnUrl(hero)}],
      pollStatuses: ['UPLOADED', 'PROCESSING', 'READY'],
    });

    expect(await run(['--write'], shop.fetchImpl)).toBe(0);

    expect(output()).toContain(`reused      ${hero} (gid://shopify/MediaImage/50)`);
    expect(output()).toMatch(/uploaded {4}sample-article--01-[0-9a-f]{8}\.jpg \(gid:\/\/shopify\/MediaImage\/1, READY\)/);
    expect(shop.fileCreates).toHaveLength(1);
    expect(shop.calls.filter((call) => call.operation === 'BlogImageFileStatus')).toHaveLength(3);
    expect(Object.keys(manifest().files)).toEqual(['sample-article--01', 'sample-article--hero']);
    expect(shop.updated).toHaveLength(1);
  });

  it('write: waits for an existing file that is still processing and reuses it without a duplicate', async () => {
    writeFileSync(join(imagesDir, 'sample-article--01.jpg'), JPEG);
    const filename = shopifyName('sample-article--01');
    const shop = fakeShopify({
      articles: [article()],
      files: [{id: 'gid://shopify/MediaImage/5', url: cdnUrl(filename), status: 'UPLOADED', alt: 'Alt text'}],
      pollStatuses: ['PROCESSING', 'READY'],
    });

    expect(await run(['--write'], shop.fetchImpl)).toBe(0);

    expect(output()).toContain(`waiting     ${filename} (gid://shopify/MediaImage/5, UPLOADED)`);
    expect(output()).toContain(`reused      ${filename} (gid://shopify/MediaImage/5, READY)`);
    expect(shop.fileCreates).toEqual([]);
    expect(shop.calls.some((call) => call.url === STAGED_URL)).toBe(false);
    expect(manifest().files['sample-article--01']).toMatchObject({fileId: 'gid://shopify/MediaImage/5', url: cdnUrl(filename)});
  });

  it('write: stops after the poll limit when an existing file never becomes READY', async () => {
    writeFileSync(join(imagesDir, 'sample-article--01.jpg'), JPEG);
    const filename = shopifyName('sample-article--01');
    const shop = fakeShopify({
      articles: [article()],
      files: [{id: 'gid://shopify/MediaImage/5', url: cdnUrl(filename), status: 'PROCESSING', alt: 'Alt text'}],
      pollStatuses: ['PROCESSING'],
    });

    expect(await run(['--write'], shop.fetchImpl)).toBe(1);

    expect(output()).toContain('sample-article--01.jpg was not READY after 30 checks.');
    expect(shop.calls.filter((call) => call.operation === 'BlogImageFileStatus')).toHaveLength(30);
    expect(shop.fileCreates).toEqual([]);
    expect(shop.updated).toEqual([]);
  });

  it('write: stops with a clear message when an existing file FAILED, without uploading a duplicate', async () => {
    writeFileSync(join(imagesDir, 'sample-article--01.jpg'), JPEG);
    const filename = shopifyName('sample-article--01');
    const shop = fakeShopify({
      articles: [article()],
      files: [{id: 'gid://shopify/MediaImage/5', url: cdnUrl(filename), status: 'FAILED', alt: 'Alt text'}],
    });

    expect(await run(['--write'], shop.fetchImpl)).toBe(1);

    expect(output()).toContain(`Shopify Files already has ${filename} (gid://shopify/MediaImage/5) with status FAILED (UNKNOWN: processing failed)`);
    expect(output()).toContain('No duplicate was created.');
    expect(shop.fileCreates).toEqual([]);
    expect(shop.calls.some((call) => call.url === STAGED_URL)).toBe(false);
  });

  it('write: ignores a processing file of another slot and uploads instead', async () => {
    writeFileSync(join(imagesDir, 'sample-article--01.jpg'), JPEG);
    const shop = fakeShopify({
      articles: [article()],
      files: [{id: 'gid://shopify/MediaImage/5', url: cdnUrl('other.jpg'), status: 'PROCESSING', alt: 'Another alt'}],
    });

    expect(await run(['--write'], shop.fetchImpl)).toBe(0);

    expect(shop.fileCreates).toHaveLength(1);
  });

  it('write: skips images that are unchanged since their upload', async () => {
    writeFileSync(join(imagesDir, 'sample-article--01.jpg'), JPEG);
    const first = fakeShopify({articles: [article()]});
    await run(['--write'], first.fetchImpl);
    lines = [];
    const second = fakeShopify({articles: [article()]});
    await run(['--write'], second.fetchImpl);
    expect(output()).toContain('uploaded    sample-article--01.jpg (unchanged since its upload)');
    expect(second.fileCreates).toEqual([]);
  });

  it('write: stops and keeps earlier uploads when Shopify fails to process a file', async () => {
    writeFileSync(join(imagesDir, 'sample-article--hero.jpg'), JPEG);
    const shop = fakeShopify({articles: [article()], pollStatuses: ['FAILED']});
    expect(await run(['--write'], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('Shopify could not process sample-article--hero.jpg (UNKNOWN: processing failed)');
    expect(shop.updated).toEqual([]);
  });

  it('write: stops when the staged upload is rejected', async () => {
    writeFileSync(join(imagesDir, 'sample-article--hero.jpg'), JPEG);
    const shop = fakeShopify({articles: [article()], uploadStatus: 403});
    expect(await run(['--write'], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('Upload of sample-article--hero.jpg failed with HTTP 403.');
    expect(output()).not.toContain('secret-signature');
    expect(shop.fileCreates).toEqual([]);
  });
});
