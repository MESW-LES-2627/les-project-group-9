import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {describe, expect, it} from 'vitest';
import {
  ARTICLE_LINK_PATHS,
  bodySlotMarkers,
  duplicateHandles,
  isShopDomain,
  parseCliArgs,
  slotStem,
  validateDraft,
  type ArticleDraft,
} from '../../app/lib/blog/drafts';
import {draft, heroSlot, slot} from './support/blog-fakes';

const errorsOf = (raw: unknown) => {
  const result = validateDraft(raw);
  return result.ok ? [] : result.errors;
};

describe('validateDraft', () => {
  it('accepts a complete draft', () => {
    expect(validateDraft(draft())).toEqual({ok: true, draft: draft()});
  });

  it('rejects non-objects', () => {
    expect(validateDraft([]).ok).toBe(false);
    expect(validateDraft(null).ok).toBe(false);
  });

  it('reports each invalid field', () => {
    const errors = errorsOf({
      ...draft(),
      handle: 'Not A Handle',
      status: 'published',
      title: '',
      tags: [],
      seo_title: 'x'.repeat(71),
      seo_description: 'x'.repeat(161),
      review_notes: 'not a list',
      image_slots: 'none',
    });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('handle'),
        expect.stringContaining('status'),
        expect.stringContaining('title is required'),
        expect.stringContaining('tags'),
        expect.stringContaining('seo_title'),
        expect.stringContaining('seo_description'),
        expect.stringContaining('review_notes'),
        expect.stringContaining('image_slots must be a list'),
      ]),
    );
  });

  it('rejects an SEO title with the brand suffix, which the storefront adds', () => {
    expect(errorsOf(draft({seo_title: 'Try On Jewelry | Jeweliette'}))).toEqual([
      expect.stringContaining('must not contain "| Jeweliette"'),
    ]);
  });

  it('accepts only tags from the vocabulary, once each', () => {
    expect(errorsOf(draft({tags: ['Rings']}))).toHaveLength(1);
    expect(errorsOf(draft({tags: ['Care', 'Care']}))).toHaveLength(1);
    expect(errorsOf(draft({tags: ['Care', 'History']}))).toEqual([]);
  });

  it('rejects body elements outside the allow list and stray attributes', () => {
    const errors = errorsOf(draft({body_html: '<p class="x">a</p><img src="https://x/a.jpg"><script>1</script><figure data-image-slot="01"></figure>'}));
    expect(errors).toEqual(
      expect.arrayContaining([
        'body_html: p must not have attributes',
        'body_html uses an element outside the allow list: img',
        'body_html uses an element outside the allow list: script',
      ]),
    );
  });

  it('allows links only to known site paths', () => {
    const body = (href: string) => `<p><a href="${href}">x</a></p><figure data-image-slot="01"></figure>`;
    expect(errorsOf(draft({body_html: body('/fitting-room')}))).toEqual([]);
    expect(errorsOf(draft({body_html: body('/pages/unknown')}))).toHaveLength(1);
    expect(errorsOf(draft({body_html: body('https://example.com')}))).toHaveLength(1);
    expect(errorsOf(draft({body_html: '<a href="/favorites" title="x">x</a><figure data-image-slot="01"></figure>'}))).toHaveLength(1);
  });

  it('allows a pull quote, separators and pair figures', () => {
    const body = '<blockquote data-variant="pull"><p>Q</p></blockquote><hr><figure data-layout="pair"><figure data-image-slot="01"></figure><figure data-image-slot="02"></figure></figure>';
    const slots = [heroSlot(), slot({id: '01', layout: 'pair'}), slot({id: '02', layout: 'pair'})];
    expect(errorsOf(draft({body_html: body, image_slots: slots}))).toEqual([]);
    expect(errorsOf(draft({body_html: '<blockquote data-variant="loud"><p>Q</p></blockquote><figure data-image-slot="01"></figure>'}))).toHaveLength(1);
    expect(errorsOf(draft({body_html: '<figure data-image-slot="01" data-layout="wide"></figure>'}))).toEqual([
      'body_html: figure must be a slot marker or a pair',
    ]);
  });

  it('checks that every body slot has exactly one marker and the reverse', () => {
    expect(errorsOf(draft({body_html: '<p>No marker</p>'}))).toEqual(['slot 01 has no marker in body_html']);
    expect(errorsOf(draft({body_html: '<figure data-image-slot="01"></figure><figure data-image-slot="01"></figure>'}))).toContain(
      'slot marker used twice: 01',
    );
    expect(errorsOf(draft({body_html: '<figure data-image-slot="01"></figure><figure data-image-slot="07"></figure>'}))).toContain(
      'slot marker without a body slot: 07',
    );
    expect(errorsOf(draft({body_html: '<figure data-image-slot="01"></figure><figure data-image-slot="hero"></figure>'}))).toContain(
      'slot marker without a body slot: hero',
    );
  });

  it('requires pair slots inside a pair and other slots outside one', () => {
    expect(errorsOf(draft({image_slots: [heroSlot(), slot({layout: 'pair'})]}))).toEqual([
      'slot 01: "pair" slots, and only they, go inside a pair figure',
    ]);
  });

  it('requires exactly one 16:9 hero and valid body slots', () => {
    expect(errorsOf(draft({image_slots: [slot()]}))).toContain('image_slots needs exactly one "hero" slot');
    expect(errorsOf(draft({image_slots: [heroSlot({ratio: '1:1', prompt: 'Aspect ratio: 1:1. No text, no logos, no watermark.'}), slot()]}))).toEqual([
      expect.stringContaining('(16:9 for the hero)'),
    ]);
    expect(errorsOf(draft({image_slots: [heroSlot({caption: 'No'}), slot()]}))).toEqual([
      'image_slots[0].caption must be null for the hero',
    ]);
    const bad = errorsOf(draft({image_slots: [heroSlot(), slot({id: '1', layout: 'hero', ratio: '2:1' as never, alt: '', caption: 5 as never})]}));
    expect(bad).toEqual(
      expect.arrayContaining([
        'image_slots[1].id must be "hero" or two digits',
        expect.stringContaining('image_slots[1].layout'),
        expect.stringContaining('image_slots[1].ratio'),
        'image_slots[1].alt is required',
        'image_slots[1].caption must be text or null',
      ]),
    );
  });

  it('requires prompts to exclude text, logos and watermarks and to state the ratio', () => {
    const errors = errorsOf(draft({image_slots: [heroSlot(), slot({prompt: 'A pretty picture.'})]}));
    expect(errors).toEqual([
      'image_slots[1].prompt must say "no text"',
      'image_slots[1].prompt must say "no logos"',
      'image_slots[1].prompt must say "no watermark"',
      'image_slots[1].prompt must state the 16:9 aspect ratio',
    ]);
  });
});

describe('bodySlotMarkers', () => {
  it('separates standalone and paired markers', () => {
    expect(
      bodySlotMarkers('<figure data-image-slot="01"></figure><figure data-layout="pair">\n<figure data-image-slot="02"></figure>\n<figure data-image-slot="03"></figure>\n</figure>'),
    ).toEqual({standalone: ['01'], paired: ['02', '03']});
  });
});

describe('the versioned Journal drafts', () => {
  const dir = join(__dirname, '../../content/blog/journal');
  const files = readdirSync(dir).filter((name) => name.endsWith('.json'));
  const drafts = files.map((file) => {
    const result = validateDraft(JSON.parse(readFileSync(join(dir, file), 'utf8')));
    expect(result, file).toMatchObject({ok: true});
    return {file, draft: (result as {draft: ArticleDraft}).draft};
  });

  it('has 14 valid drafts named after their handle, with unique handles', () => {
    expect(files).toHaveLength(14);
    for (const {file, draft: item} of drafts) expect(file).toBe(`${item.handle}.json`);
    expect(duplicateHandles(drafts.map((item) => item.draft))).toEqual([]);
  });

  it('gives every article a hero and two to four body images, with varied layouts', () => {
    const layouts = new Set<string>();
    for (const {draft: item} of drafts) {
      expect(item.image_slots.filter((s) => s.id === 'hero'), item.handle).toHaveLength(1);
      expect(item.image_slots.length - 1, item.handle).toBeGreaterThanOrEqual(2);
      expect(item.image_slots.length - 1, item.handle).toBeLessThanOrEqual(4);
      item.image_slots.forEach((s) => layouts.add(s.layout));
    }
    expect([...layouts].sort()).toEqual(['content', 'half', 'hero', 'inline', 'pair', 'wide']);
  });

  it('balances store guides with buying guides, style, care and history', () => {
    const count = (tag: string) => drafts.filter(({draft: item}) => item.tags.includes(tag)).length;
    expect(count('Brand')).toBe(6);
    for (const tag of ['Guides', 'Style', 'Care', 'History']) expect(count(tag), tag).toBeGreaterThan(0);
  });

  it('keeps the try-on SEO title without the brand suffix', () => {
    const tryOn = drafts.find(({draft: item}) => item.handle === 'try-on-earrings-and-necklaces-with-your-camera');
    expect(tryOn?.draft.seo_title).toBe('Try On Jewelry with Your Phone Camera');
  });

  it('links only to routes that exist', () => {
    for (const path of ARTICLE_LINK_PATHS) {
      const route = path === '/blogs/journal' ? 'blogs.$blogHandle._index' : path.slice(1).replace(/\//g, '.');
      const candidates = [route, `${route}._index`];
      const exists = candidates.some((name) => readdirSync(join(__dirname, '../../app/routes')).includes(`${name}.tsx`));
      expect(exists, path).toBe(true);
    }
  });

  it('spells the brand consistently', () => {
    for (const file of files) {
      expect(readFileSync(join(dir, file), 'utf8'), file).not.toMatch(/jewelliette|jeweliete|juweliette/i);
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

describe('slotStem', () => {
  it('joins handle and slot id with a double hyphen', () => {
    expect(slotStem('a-b', 'hero')).toBe('a-b--hero');
  });
});
