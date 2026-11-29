import type {ReactNode} from 'react';
import {render, screen, within} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({loaderData: {} as unknown}));

vi.mock('react-router', () => ({
  Link: ({
    children,
    to,
    prefetch: _prefetch,
    ...props
  }: {children?: ReactNode; to: string; prefetch?: string; className?: string}) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useLoaderData: () => mocks.loaderData,
}));

vi.mock('@shopify/hydrogen', () => ({
  Image: ({alt}: {alt?: string}) => <img alt={alt ?? ''} />,
  getPaginationVariables: () => ({}),
  // Renders the current page only; the pagination links are Hydrogen's.
  Pagination: <T,>({
    connection,
    children,
  }: {
    connection: {nodes: T[]};
    children: (props: {
      nodes: T[];
      isLoading: boolean;
      PreviousLink: () => null;
      NextLink: () => null;
    }) => ReactNode;
  }) => <>{children({nodes: connection.nodes, isLoading: false, PreviousLink: () => null, NextLink: () => null})}</>,
}));

import Article from '~/routes/blogs.$blogHandle.$articleHandle';
import Blog from '~/routes/blogs.$blogHandle._index';
import Blogs from '~/routes/blogs._index';

const pageInfo = (hasPreviousPage = false) => ({
  hasPreviousPage,
  hasNextPage: false,
  startCursor: null,
  endCursor: null,
});

type ArticleData = {
  id: string;
  handle: string;
  title: string;
  excerpt: string | null;
  contentHtml: string;
  publishedAt: string;
  tags: string[];
  author: {name: string} | null;
  image: {id: string; altText: string | null; url: string; width: number; height: number} | null;
  seo: {title: string | null; description: string | null};
};

const IMAGE = {id: 'img', altText: 'Pieces on linen', url: 'https://cdn.shopify.com/a.jpg', width: 1600, height: 900};

const ARTICLE: ArticleData = {
  id: 'gid://shopify/Article/1',
  handle: 'welcome',
  title: 'Welcome',
  excerpt: 'A short excerpt.',
  contentHtml: '<p>Body text</p><script>alert(1)</script>',
  publishedAt: '2026-11-12T10:00:00Z',
  tags: ['Guides', 'Rings'],
  author: {name: 'Jeweliette'},
  image: IMAGE,
  seo: {title: null, description: null},
};

const CARD = {
  id: 'gid://shopify/Article/1',
  handle: 'welcome',
  title: 'Welcome',
  excerpt: null,
  publishedAt: '2026-11-12T10:00:00Z',
  author: null,
  image: null,
  blog: {handle: 'journal'},
};

beforeEach(() => {
  mocks.loaderData = {};
});

describe('article page', () => {
  function renderArticle(article: Partial<ArticleData> = {}) {
    mocks.loaderData = {blog: {handle: 'journal', title: 'Journal'}, article: {...ARTICLE, ...article}};
    return render(<Article />);
  }

  it('shows the title, byline, excerpt, featured image, safe body, tags and back link', () => {
    renderArticle();

    expect(screen.getByRole('heading', {level: 1, name: 'Welcome'})).toBeInTheDocument();
    expect(screen.getByText('November 12, 2026')).toHaveAttribute('datetime', '2026-11-12T10:00:00Z');
    expect(screen.getByText('By Jeweliette')).toBeInTheDocument();
    expect(screen.getByText('A short excerpt.')).toBeInTheDocument();
    expect(screen.getByRole('img', {name: 'Pieces on linen'})).toBeInTheDocument();
    expect(screen.getByText('Body text')).toBeInTheDocument();
    expect(document.querySelector('script')).toBeNull();
    expect(within(screen.getByRole('list', {name: 'Tags:'})).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('link', {name: /Back to Journal/})).toHaveAttribute('href', '/blogs/journal');
  });

  it('shows a hidden placeholder without a featured image and no tag footer without tags', () => {
    const {container} = renderArticle({image: null, tags: [], excerpt: null, author: null});

    expect(screen.queryByRole('img')).toBeNull();
    expect(container.querySelector('[data-placeholder]')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('list', {name: 'Tags:'})).toBeNull();
    expect(container.querySelector('article > footer')).toBeNull();
    expect(screen.queryByText(/^By /)).toBeNull();
  });

  it('falls back to the title as alt text when the image has none', () => {
    renderArticle({image: {...IMAGE, altText: null}});

    expect(screen.getByRole('img', {name: 'Welcome'})).toBeInTheDocument();
  });
});

describe('blog listing page', () => {
  it('lists article cards under an accessible region', () => {
    mocks.loaderData = {
      blog: {title: 'Journal', handle: 'journal', seo: null, articles: {nodes: [CARD], pageInfo: pageInfo()}},
    };
    render(<Blog />);

    expect(screen.getByRole('heading', {level: 1, name: 'Journal'})).toBeInTheDocument();
    const region = screen.getByRole('region', {name: 'Articles'});
    expect(within(region).getByRole('link', {name: 'Welcome'})).toHaveAttribute('href', '/blogs/journal/welcome');
    expect(screen.queryByText('No articles yet. Check back soon.')).toBeNull();
  });

  it('shows the empty state for a blog without articles', () => {
    mocks.loaderData = {
      blog: {title: 'Journal', handle: 'journal', seo: null, articles: {nodes: [], pageInfo: pageInfo()}},
    };
    render(<Blog />);

    expect(screen.getByText('No articles yet. Check back soon.')).toBeInTheDocument();
    expect(screen.queryByRole('region', {name: 'Articles'})).toBeNull();
  });

  it('keeps the list, not the empty state, on a page past the first', () => {
    mocks.loaderData = {
      blog: {title: 'Journal', handle: 'journal', seo: null, articles: {nodes: [], pageInfo: pageInfo(true)}},
    };
    render(<Blog />);

    expect(screen.queryByText('No articles yet. Check back soon.')).toBeNull();
    expect(screen.getByRole('region', {name: 'Articles'})).toBeInTheDocument();
  });
});

describe('blogs index page', () => {
  it('links to each blog', () => {
    mocks.loaderData = {blogs: {nodes: [{title: 'Journal', handle: 'journal'}], pageInfo: pageInfo()}};
    render(<Blogs />);

    expect(screen.getByRole('heading', {level: 1, name: 'Blogs'})).toBeInTheDocument();
    expect(screen.getByRole('link', {name: /Journal/})).toHaveAttribute('href', '/blogs/journal');
    expect(screen.queryByText('No blogs yet.')).toBeNull();
  });

  it('shows the empty state when the shop has no blogs', () => {
    mocks.loaderData = {blogs: {nodes: [], pageInfo: pageInfo()}};
    render(<Blogs />);

    expect(screen.getByText('No blogs yet.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
