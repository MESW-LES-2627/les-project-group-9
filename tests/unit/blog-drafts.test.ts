import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {describe, expect, it} from 'vitest';
import {
  duplicateHandles,
  isShopDomain,
  parseCliArgs,
  planDrafts,
  toArticleCreateInput,
  validateDraft,
  type ArticleDraft,
} from '../../app/lib/blog/drafts';
import {hasHtmlAttributes, listHtmlTags} from '../../app/lib/safe-html';

const inspect = (html: string) => ({
  tags: listHtmlTags(html),
  hasAttributes: hasHtmlAttributes(html),
});

function draft(overrides: Partial<ArticleDraft> = {}): ArticleDraft {
  return {
    handle: 'sample-article',
    status: 'draft',
    title: 'Sample',
    excerpt: 'Short & sweet <summary>',
    author: 'Jeweliette',
    tags: ['Guides'],
    body_html: '<p>Body</p>',
    seo_title: 'Sample SEO title',
    seo_description: 'Sample SEO description',
    image_url: null,
    image_alt: 'Alt text',
    image_prompt: 'A prompt',
    review_notes: ['Check facts'],
    ...overrides,
  };
}

describe('validateDraft', () => {
  it('accepts a complete draft', () => {
    expect(validateDraft(draft(), inspect)).toEqual({ok: true, draft: draft()});
  });

  it('rejects non-objects', () => {
    expect(validateDraft([], inspect).ok).toBe(false);
    expect(validateDraft(null, inspect).ok).toBe(false);
  });

  it('reports each invalid field', () => {
    const result = validateDraft(
      {
        ...draft(),
        handle: 'Not A Handle',
        status: 'published',
        title: '',
        tags: [],
        seo_title: 'x'.repeat(71),
        seo_description: 'x'.repeat(161),
        image_url: 'http://insecure.example/a.jpg',
        review_notes: 'not a list',
      },
      inspect,
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('handle'),
        expect.stringContaining('status'),
        expect.stringContaining('title is required'),
        expect.stringContaining('tags'),
        expect.stringContaining('seo_title'),
        expect.stringContaining('seo_description'),
        expect.stringContaining('image_url'),
        expect.stringContaining('review_notes'),
      ]),
    );
  });

  it('rejects body elements outside the allow list and any attribute', () => {
    const result = validateDraft(
      draft({body_html: '<p class="x">a</p><img src="https://x/a.jpg"><script>1</script>'}),
      inspect,
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toContain('body_html uses elements outside the allow list: img, script');
    expect(result.errors).toContain('body_html must not use attributes');
  });

  it('accepts an https image URL', () => {
    expect(validateDraft(draft({image_url: 'https://cdn.shopify.com/a.jpg'}), inspect).ok).toBe(true);
  });
});

describe('the versioned Journal drafts', () => {
  const dir = join(__dirname, '../../content/blog/journal');
  const files = readdirSync(dir).filter((name) => name.endsWith('.json'));
  const parsed = files.map((file) => ({
    file,
    result: validateDraft(JSON.parse(readFileSync(join(dir, file), 'utf8')), inspect),
  }));

  it('has six valid drafts named after their handle', () => {
    expect(files).toHaveLength(6);
    for (const {file, result} of parsed) {
      expect(result, file).toMatchObject({ok: true});
      if (result.ok) expect(file).toBe(`${result.draft.handle}.json`);
    }
  });

  it('uses unique handles and has no image URL yet', () => {
    const drafts = parsed.flatMap(({result}) => (result.ok ? [result.draft] : []));
    expect(duplicateHandles(drafts)).toEqual([]);
    expect(drafts.every((item) => item.image_url === null)).toBe(true);
  });

  it('spells the brand consistently', () => {
    for (const file of files) {
      const text = readFileSync(join(dir, file), 'utf8');
      expect(text, file).not.toMatch(/jewelliette|jeweliete|juweliette/i);
    }
  });
});

describe('duplicateHandles', () => {
  it('lists handles used more than once', () => {
    expect(duplicateHandles([draft(), draft(), draft({handle: 'other'})])).toEqual(['sample-article']);
  });
});

describe('isShopDomain', () => {
  it('accepts only bare *.myshopify.com domains', () => {
    expect(isShopDomain('jeweliette-test.myshopify.com')).toBe(true);
    expect(isShopDomain('mock.shop')).toBe(false);
    expect(isShopDomain('https://jeweliette-test.myshopify.com')).toBe(false);
    expect(isShopDomain('jeweliette-test.myshopify.com/admin')).toBe(false);
    expect(isShopDomain('evil.com?x=.myshopify.com')).toBe(false);
    expect(isShopDomain('myshopify.com')).toBe(false);
    expect(isShopDomain(undefined)).toBe(false);
  });
});

describe('parseCliArgs', () => {
  it('defaults to a dry run', () => {
    expect(parseCliArgs([])).toEqual({ok: true, options: {write: false}});
    expect(parseCliArgs(['--dry-run'])).toEqual({ok: true, options: {write: false}});
  });

  it('enables writes only with --write', () => {
    expect(parseCliArgs(['--write'])).toEqual({ok: true, options: {write: true}});
  });

  it('rejects unknown and contradictory arguments', () => {
    expect(parseCliArgs(['--force']).ok).toBe(false);
    expect(parseCliArgs(['-w']).ok).toBe(false);
    expect(parseCliArgs(['--write', '--dry-run']).ok).toBe(false);
  });
});

describe('planDrafts', () => {
  it('skips drafts whose handle already exists', () => {
    const a = draft({handle: 'a'});
    const b = draft({handle: 'b'});
    expect(planDrafts([a, b], new Set(['b', 'unrelated']))).toEqual({create: [a], skip: [b]});
  });
});

describe('toArticleCreateInput', () => {
  it('creates an unpublished article without review fields', () => {
    const input = toArticleCreateInput(draft(), 'gid://shopify/Blog/1');
    expect(input).toEqual({
      blogId: 'gid://shopify/Blog/1',
      handle: 'sample-article',
      title: 'Sample',
      author: {name: 'Jeweliette'},
      summary: '<p>Short &amp; sweet &lt;summary&gt;</p>',
      body: '<p>Body</p>',
      tags: ['Guides'],
      isPublished: false,
      metafields: [
        {namespace: 'global', key: 'title_tag', type: 'single_line_text_field', value: 'Sample SEO title'},
        {namespace: 'global', key: 'description_tag', type: 'single_line_text_field', value: 'Sample SEO description'},
      ],
    });
    expect(JSON.stringify(input)).not.toMatch(/image_prompt|review_notes|A prompt|Check facts/);
  });

  it('adds the image with its alt text when a URL exists', () => {
    const input = toArticleCreateInput(draft({image_url: 'https://cdn.shopify.com/a.jpg'}), 'gid://shopify/Blog/1');
    expect(input.image).toEqual({url: 'https://cdn.shopify.com/a.jpg', altText: 'Alt text'});
  });
});
