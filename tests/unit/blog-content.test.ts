import {describe, expect, it} from 'vitest';
import {
  articlePath,
  blogPath,
  contentMeta,
  truncateDescription,
} from '../../app/lib/blog/content';

describe('blog paths', () => {
  it('builds encoded in-app paths', () => {
    expect(blogPath('journal')).toBe('/blogs/journal');
    expect(articlePath('journal', 'choosing-your-ring-size')).toBe(
      '/blogs/journal/choosing-your-ring-size',
    );
    expect(articlePath('a b', 'c/d')).toBe('/blogs/a%20b/c%2Fd');
  });
});

describe('truncateDescription', () => {
  it('keeps short text and collapses whitespace', () => {
    expect(truncateDescription('  A   short\n text ')).toBe('A short text');
  });

  it('cuts long text at a word boundary with an ellipsis', () => {
    const result = truncateDescription('word '.repeat(60));
    expect(result.length).toBeLessThanOrEqual(160);
    expect(result.endsWith('word…')).toBe(true);
  });
});

describe('contentMeta', () => {
  const find = (tags: ReturnType<typeof contentMeta>, key: string) =>
    tags.find((tag) => 'property' in tag ? tag.property === key : 'name' in tag && tag.name === key);

  it('prefers the Shopify SEO fields', () => {
    const tags = contentMeta(
      {
        title: 'Article title',
        seo: {title: 'SEO title', description: 'SEO description'},
        summary: 'Summary',
        type: 'article',
      },
      'Fallback',
    );
    expect(tags[0]).toEqual({title: 'SEO title | Jeweliette'});
    expect(find(tags, 'description')).toEqual({name: 'description', content: 'SEO description'});
    expect(find(tags, 'og:title')).toEqual({property: 'og:title', content: 'SEO title'});
  });

  it('falls back to the title, the summary and then the fallback description', () => {
    const withSummary = contentMeta(
      {title: 'Article title', seo: {title: ' ', description: null}, summary: 'Summary', type: 'article'},
      'Fallback',
    );
    expect(withSummary[0]).toEqual({title: 'Article title | Jeweliette'});
    expect(find(withSummary, 'description')).toEqual({name: 'description', content: 'Summary'});

    const bare = contentMeta({title: 'Blog', type: 'website'}, 'Fallback');
    expect(find(bare, 'description')).toEqual({name: 'description', content: 'Fallback'});
    expect(find(bare, 'og:type')).toEqual({property: 'og:type', content: 'website'});
  });

  it('adds image and publish time tags when available', () => {
    const tags = contentMeta(
      {
        title: 'Article',
        image: {url: 'https://cdn.shopify.com/a.jpg', altText: 'Alt'},
        publishedAt: '2026-11-01T10:00:00Z',
        type: 'article',
      },
      'Fallback',
    );
    expect(find(tags, 'og:image')).toEqual({property: 'og:image', content: 'https://cdn.shopify.com/a.jpg'});
    expect(find(tags, 'og:image:alt')).toEqual({property: 'og:image:alt', content: 'Alt'});
    expect(find(tags, 'article:published_time')).toEqual({
      property: 'article:published_time',
      content: '2026-11-01T10:00:00Z',
    });
  });
});
