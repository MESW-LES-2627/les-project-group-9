import {describe, expect, it} from 'vitest';
import {loader as blogsLoader} from '../../app/routes/blogs._index';
import {loader as blogLoader, meta as blogMeta} from '../../app/routes/blogs.$blogHandle._index';
import {loader as articleLoader, meta as articleMeta} from '../../app/routes/blogs.$blogHandle.$articleHandle';
import {toAppLocale} from '../../app/lib/i18n';

type QueryOptions = {variables?: Record<string, unknown>};

/** Fake storefront returning `result` and recording each query's variables. */
function storefront(result: unknown) {
  const calls: QueryOptions[] = [];
  return {
    calls,
    context: {
      storefront: {
        i18n: {language: 'PT_PT', country: 'PT'},
        query: async (_query: string, options: QueryOptions = {}) => {
          calls.push(options);
          return result;
        },
      },
    } as never,
  };
}

const request = (path: string) => new Request(`https://shop.test${path}`);

async function statusOf(promise: Promise<unknown>) {
  try {
    await promise;
    return 200;
  } catch (error) {
    if (error instanceof Response) return error.status;
    throw error;
  }
}

const emptyArticles = {
  nodes: [],
  pageInfo: {hasPreviousPage: false, hasNextPage: false, startCursor: null, endCursor: null},
};

const ARTICLE = {
  id: 'gid://shopify/Article/1',
  handle: 'welcome',
  title: 'Welcome',
  excerpt: 'Excerpt',
  contentHtml: '<p>Body</p>',
  publishedAt: '2026-11-01T10:00:00Z',
  tags: [],
  author: {name: 'Jeweliette'},
  image: null,
  seo: {title: null, description: null},
};

const rootMatch = {
  id: 'root',
  loaderData: {locale: toAppLocale({language: 'EN', country: 'US'})},
};

describe('blog listing loader', () => {
  it('returns an empty blog without failing', async () => {
    const blog = {title: 'Journal', handle: 'journal', seo: null, articles: emptyArticles};
    const {context, calls} = storefront({blog});

    const data = await blogLoader({context, request: request('/blogs/journal'), params: {blogHandle: 'journal'}} as never);

    expect(data.blog.articles.nodes).toEqual([]);
    expect(calls[0].variables).toMatchObject({blogHandle: 'journal'});
    // The active language comes from Hydrogen's i18n, never from the loader.
    expect(calls[0].variables).not.toHaveProperty('language');
    expect(calls[0].variables).not.toHaveProperty('country');
  });

  it('answers 404 for an unknown blog', async () => {
    const {context} = storefront({blog: null});
    expect(
      await statusOf(blogLoader({context, request: request('/blogs/missing'), params: {blogHandle: 'missing'}} as never)),
    ).toBe(404);
  });

  it('builds meta from the blog, with a fallback title for errors', () => {
    const tags = blogMeta({
      data: {blog: {title: 'Journal', handle: 'journal', seo: {title: null, description: null}, articles: emptyArticles}},
      matches: [rootMatch],
    } as never);
    expect(tags[0]).toEqual({title: 'Journal | Jeweliette'});

    expect(blogMeta({data: undefined, matches: [rootMatch]} as never)).toEqual([{title: 'Blogs | Jeweliette'}]);
  });
});

describe('article loader', () => {
  it('returns the article and its blog', async () => {
    const {context} = storefront({blog: {handle: 'journal', title: 'Journal', articleByHandle: ARTICLE}});
    const data = await articleLoader({
      context,
      request: request('/blogs/journal/welcome'),
      params: {blogHandle: 'journal', articleHandle: 'welcome'},
    } as never);
    expect(data).toEqual({blog: {handle: 'journal', title: 'Journal'}, article: ARTICLE});
  });

  it('answers 404 for a missing blog or article', async () => {
    const missingBlog = storefront({blog: null});
    const missingArticle = storefront({blog: {handle: 'journal', title: 'Journal', articleByHandle: null}});
    const params = {blogHandle: 'journal', articleHandle: 'nope'};
    expect(await statusOf(articleLoader({context: missingBlog.context, request: request('/blogs/journal/nope'), params} as never))).toBe(404);
    expect(await statusOf(articleLoader({context: missingArticle.context, request: request('/blogs/journal/nope'), params} as never))).toBe(404);
  });

  it('builds meta from the article SEO fields and excerpt', () => {
    const tags = articleMeta({
      data: {blog: {handle: 'journal', title: 'Journal'}, article: {...ARTICLE, seo: {title: 'SEO', description: null}}},
      matches: [rootMatch],
    } as never);
    expect(tags).toEqual(
      expect.arrayContaining([
        {title: 'SEO | Jeweliette'},
        {name: 'description', content: 'Excerpt'},
        {property: 'og:type', content: 'article'},
      ]),
    );
    expect(articleMeta({data: undefined, matches: [rootMatch]} as never)).toEqual([{title: 'Article | Jeweliette'}]);
  });
});

describe('blogs index loader', () => {
  it('returns the blogs connection', async () => {
    const blogs = {nodes: [], pageInfo: emptyArticles.pageInfo};
    const {context} = storefront({blogs});
    expect(await blogsLoader({context, request: request('/blogs')} as never)).toEqual({blogs});
  });
});
