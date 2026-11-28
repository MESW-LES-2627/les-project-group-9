import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {describe, expect, it} from 'vitest';
import {
  buildArticleBody,
  EMPTY_MANIFEST,
  heroImage,
  renderSlotFigure,
  slotPositions,
  slotsWithoutImage,
  validateManifest,
  type ImageManifest,
} from '../../app/lib/blog/article-body';
import {
  changedFields,
  countSlotsWithoutImage,
  desiredArticle,
  imageMatchesFile,
  normalizeBodyHtml,
  planSync,
  toArticleCreateInput,
  toArticleUpdateInput,
} from '../../app/lib/blog/article-sync';
import {parseSafeHtml} from '../../app/lib/safe-html';
import {draft, heroSlot, shopifyArticle, slot} from './support/blog-fakes';

const upload = (filename: string) => ({
  filename,
  sha256: 'abcdef0123456789',
  fileId: 'gid://shopify/MediaImage/1',
  url: `https://cdn.shopify.com/s/files/1/0001/files/${filename}?v=1`,
  width: 1600,
  height: 900,
});

const withUploads = (...stems: string[]): ImageManifest => ({
  version: 1,
  files: Object.fromEntries(stems.map((stem) => [stem, upload(`${stem}-abcdef01.jpg`)])),
});

describe('renderSlotFigure', () => {
  it('renders a placeholder figure with layout, ratio and caption', () => {
    expect(renderSlotFigure(slot({layout: 'wide', ratio: '21:9', caption: 'Rings & chains'}), null)).toBe(
      '<figure data-image-slot="01" data-layout="wide" data-ratio="21:9"><figcaption>Rings &amp; chains</figcaption></figure>',
    );
    expect(renderSlotFigure(slot({layout: 'pair', ratio: '1:1'}), null)).toBe('<figure data-image-slot="01" data-ratio="1:1"></figure>');
  });

  it('includes the uploaded image with escaped alt text and its size', () => {
    expect(renderSlotFigure(slot({alt: 'A "quoted" alt'}), upload('a.jpg'))).toBe(
      '<figure data-image-slot="01" data-ratio="16:9"><img src="https://cdn.shopify.com/s/files/1/0001/files/a.jpg?v=1" alt="A &quot;quoted&quot; alt" width="1600" height="900"></figure>',
    );
  });

  it('produces markup the storefront parser keeps', () => {
    const html = renderSlotFigure(slot({layout: 'inline', ratio: '4:5', caption: 'Cap'}), upload('a.jpg'));
    const [figure] = parseSafeHtml(html);
    expect(figure).toMatchObject({tag: 'figure', attrs: {'data-image-slot': '01', 'data-layout': 'inline', 'data-ratio': '4:5'}});
    expect(figure.type === 'element' && figure.children.map((child) => child.type === 'element' && child.tag)).toEqual(['img', 'figcaption']);
  });
});

describe('buildArticleBody', () => {
  it('expands every slot marker, inside pairs too', () => {
    const item = draft({
      body_html: '<p>a</p><figure data-layout="pair"><figure data-image-slot="01"></figure><figure data-image-slot="02"></figure></figure>',
      image_slots: [heroSlot(), slot({id: '01', layout: 'pair', ratio: '1:1'}), slot({id: '02', layout: 'pair', ratio: '1:1'})],
    });
    expect(buildArticleBody(item, withUploads('sample-article--02'))).toBe(
      '<p>a</p><figure data-layout="pair"><figure data-image-slot="01" data-ratio="1:1"></figure><figure data-image-slot="02" data-ratio="1:1"><img src="https://cdn.shopify.com/s/files/1/0001/files/sample-article--02-abcdef01.jpg?v=1" alt="Alt text" width="1600" height="900"></figure></figure>',
    );
  });
});

describe('heroImage and slotsWithoutImage', () => {
  it('use the manifest', () => {
    expect(heroImage(draft(), EMPTY_MANIFEST)).toBeNull();
    const manifest = withUploads('sample-article--hero');
    expect(heroImage(draft(), manifest)).toEqual({
      url: manifest.files['sample-article--hero'].url,
      altText: 'Hero alt',
      filename: 'sample-article--hero-abcdef01.jpg',
    });
    expect(slotsWithoutImage(draft(), manifest).map((s) => s.id)).toEqual(['01']);
    expect(countSlotsWithoutImage([draft(), draft({handle: 'other'})], manifest)).toBe(3);
  });
});

describe('slotPositions', () => {
  it('describes the hero, section headings and pair sides', () => {
    const item = draft({
      body_html: '<figure data-image-slot="01"></figure><h2>Mixing <em>tones</em></h2><figure data-layout="pair"><figure data-image-slot="02"></figure><figure data-image-slot="03"></figure></figure>',
      image_slots: [heroSlot(), slot({id: '01'}), slot({id: '02', layout: 'pair'}), slot({id: '03', layout: 'pair'})],
    });
    const positions = slotPositions(item);
    expect(positions.get('hero')).toContain('Featured image');
    expect(positions.get('01')).toBe('Body image 1 of 3, before the first heading');
    expect(positions.get('02')).toBe('Body image 2 of 3, in the section “Mixing tones”, left of a pair');
    expect(positions.get('03')).toBe('Body image 3 of 3, in the section “Mixing tones”, right of a pair');
  });
});

describe('validateManifest', () => {
  it('accepts the versioned manifest and complete entries', () => {
    const manifest = JSON.parse(readFileSync(join(__dirname, '../../content/blog/journal/images/manifest.json'), 'utf8'));
    expect(validateManifest(manifest).ok).toBe(true);
    expect(validateManifest(withUploads('a--hero')).ok).toBe(true);
  });

  it('rejects other shapes and non-Shopify URLs', () => {
    expect(validateManifest(null).ok).toBe(false);
    expect(validateManifest({version: 2, files: {}}).ok).toBe(false);
    expect(validateManifest({version: 1, files: {x: {...upload('a.jpg'), url: 'https://evil.example/a.jpg'}}}).ok).toBe(false);
    expect(validateManifest({version: 1, files: {x: {filename: 'a.jpg'}}}).ok).toBe(false);
  });
});

describe('imageMatchesFile', () => {
  it('matches the Shopify file name, also with a suffix Shopify added', () => {
    expect(imageMatchesFile('https://cdn.shopify.com/s/files/1/files/a--hero-abcdef01.jpg?v=2', 'a--hero-abcdef01.jpg')).toBe(true);
    expect(imageMatchesFile('https://cdn.shopify.com/s/files/1/files/a--hero-abcdef01_1234.jpg', 'a--hero-abcdef01.jpg')).toBe(true);
    expect(imageMatchesFile('https://cdn.shopify.com/s/files/1/files/other.jpg', 'a--hero-abcdef01.jpg')).toBe(false);
    expect(imageMatchesFile('not a url', 'a.jpg')).toBe(false);
  });
});

describe('normalizeBodyHtml', () => {
  it('ignores the line breaks Shopify adds between tags, not meaningful spaces', () => {
    expect(normalizeBodyHtml('<ul>\n<li>\n<strong>A</strong> b</li>\n</ul>')).toBe('<ul><li><strong>A</strong> b</li></ul>');
    expect(normalizeBodyHtml('<p><strong>a</strong> <em>b</em></p>')).toBe('<p><strong>a</strong> <em>b</em></p>');
  });
});

describe('changedFields', () => {
  const desired = desiredArticle(draft(), EMPTY_MANIFEST);
  const current = shopifyArticle({body: desired.body, summary: desired.summary});

  it('is empty when every managed field matches (tag order ignored)', () => {
    expect(changedFields({...current, tags: ['Guides']}, desired)).toEqual([]);
  });

  it('treats a body Shopify only reformatted as unchanged', () => {
    const item = draft({body_html: '<ul>\n<li><strong>A</strong> b</li>\n</ul>\n<figure data-image-slot="01"></figure>'});
    const wanted = desiredArticle(item, EMPTY_MANIFEST);
    const stored = wanted.body.replace('<li><strong>', '<li>\n<strong>');
    expect(changedFields(shopifyArticle({body: stored, summary: wanted.summary}), wanted)).toEqual([]);
    expect(changedFields(shopifyArticle({body: stored.replace('A</strong> b', 'A</strong>b'), summary: wanted.summary}), wanted)).toEqual(['body']);
  });

  it('lists each differing managed field', () => {
    expect(
      changedFields(
        {...current, body: 'x', summary: null, tags: ['Care'], author: 'Someone', titleTag: 'Old | Jeweliette'},
        desired,
      ),
    ).toEqual(['body', 'summary', 'tags', 'author', 'seo']);
  });

  it('leaves the featured image alone until the hero is uploaded', () => {
    expect(changedFields({...current, image: {url: 'https://cdn.shopify.com/manual.jpg', altText: 'Manual'}}, desired)).toEqual([]);
    const withHero = desiredArticle(draft(), withUploads('sample-article--hero'));
    const body = withHero.body;
    expect(changedFields({...current, body}, withHero)).toEqual(['image']);
    expect(
      changedFields({...current, body, image: {url: 'https://cdn.shopify.com/s/files/articles/sample-article--hero-abcdef01.jpg', altText: 'Hero alt'}}, withHero),
    ).toEqual([]);
    expect(
      changedFields({...current, body, image: {url: 'https://cdn.shopify.com/s/files/articles/sample-article--hero-abcdef01.jpg', altText: 'Old alt'}}, withHero),
    ).toEqual(['image']);
  });
});

describe('toArticleCreateInput', () => {
  it('creates an unpublished article without review fields or prompts', () => {
    const input = toArticleCreateInput(draft(), 'gid://shopify/Blog/1', EMPTY_MANIFEST);
    expect(input).toEqual({
      blogId: 'gid://shopify/Blog/1',
      handle: 'sample-article',
      title: 'Sample',
      author: {name: 'Jeweliette'},
      summary: '<p>Short &amp; sweet &lt;summary&gt;</p>',
      body: '<p>Body</p>\n<figure data-image-slot="01" data-ratio="16:9"></figure>',
      tags: ['Guides'],
      isPublished: false,
      metafields: [
        {namespace: 'global', key: 'title_tag', type: 'single_line_text_field', value: 'Sample SEO title'},
        {namespace: 'global', key: 'description_tag', type: 'single_line_text_field', value: 'Sample SEO description'},
      ],
    });
    expect(JSON.stringify(input)).not.toMatch(/prompt|review_notes|Check facts|Subject/);
  });

  it('adds the featured image once the hero is uploaded', () => {
    const input = toArticleCreateInput(draft(), 'gid://shopify/Blog/1', withUploads('sample-article--hero'));
    expect(input.image).toEqual({url: expect.stringContaining('sample-article--hero-abcdef01.jpg'), altText: 'Hero alt'});
  });
});

describe('toArticleUpdateInput', () => {
  it('sends only the changed managed fields, never publication fields', () => {
    const desired = desiredArticle(draft(), withUploads('sample-article--hero'));
    expect(toArticleUpdateInput(desired, ['body', 'seo'])).toEqual({
      body: desired.body,
      metafields: expect.arrayContaining([expect.objectContaining({key: 'title_tag'})]),
    });
    const all = toArticleUpdateInput(desired, ['body', 'summary', 'tags', 'author', 'seo', 'image']);
    expect(Object.keys(all).sort()).toEqual(['author', 'body', 'image', 'metafields', 'summary', 'tags']);
    expect(JSON.stringify(all)).not.toMatch(/isPublished|publishDate|handle|"title"|blogId/);
  });
});

describe('planSync', () => {
  it('creates missing drafts, updates changed ones, skips unchanged and unmanaged articles', () => {
    const unchangedDraft = draft({handle: 'same'});
    const same = desiredArticle(unchangedDraft, EMPTY_MANIFEST);
    const articles = [
      shopifyArticle({id: 'gid://shopify/Article/1', handle: 'sample-article', title: 'Old title', isPublished: true, publishedAt: '2026-11-01T00:00:00Z'}),
      shopifyArticle({id: 'gid://shopify/Article/2', handle: 'same', body: same.body, summary: same.summary}),
      shopifyArticle({id: 'gid://shopify/Article/3', handle: 'manual-article'}),
    ];
    const plan = planSync([draft(), unchangedDraft, draft({handle: 'new-one'})], articles, EMPTY_MANIFEST);
    expect(plan.create.map((d) => d.handle)).toEqual(['new-one']);
    expect(plan.update.map(({draft: d, fields}) => [d.handle, fields])).toEqual([['sample-article', ['body', 'summary']]]);
    expect(plan.unchanged.map(({draft: d}) => d.handle)).toEqual(['same']);
    expect(plan.unmanaged.map((a) => a.handle)).toEqual(['manual-article']);
    expect(plan.titleDiffers).toEqual(['sample-article']);
  });
});
