import {render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import type {ArticleItemFragment} from 'storefrontapi.generated';
import {ArticleCard} from '~/components/blog/ArticleCard';
import {ArticleTags} from '~/components/blog/ArticleTags';
import {LocaleContext, toAppLocale} from '~/lib/i18n';

vi.mock('react-router', () => ({
  Link: ({
    children,
    to,
    prefetch: _prefetch,
    ...props
  }: React.PropsWithChildren<{to: string; prefetch?: string; className?: string}>) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('@shopify/hydrogen', () => ({
  Image: ({alt}: {alt?: string}) => <img alt={alt ?? ''} />,
}));

function article(overrides: Partial<ArticleItemFragment> = {}): ArticleItemFragment {
  return {
    id: 'gid://shopify/Article/1',
    handle: 'welcome',
    title: 'Welcome',
    excerpt: 'A short excerpt.',
    publishedAt: '2026-11-12T10:00:00Z',
    author: {name: 'Jeweliette'},
    image: {id: 'img', altText: 'Pieces on linen', url: 'https://cdn.shopify.com/a.jpg', width: 1600, height: 900},
    blog: {handle: 'journal'},
    ...overrides,
  } as ArticleItemFragment;
}

describe('ArticleCard', () => {
  it('shows the title as a link to the article, with image alt, date, author and excerpt', () => {
    render(<ArticleCard article={article()} />);

    expect(screen.getByRole('link', {name: 'Welcome'})).toHaveAttribute('href', '/blogs/journal/welcome');
    expect(screen.getByRole('img', {name: 'Pieces on linen'})).toBeInTheDocument();
    expect(screen.getByText('November 12, 2026')).toHaveAttribute('datetime', '2026-11-12T10:00:00Z');
    expect(screen.getByText('By Jeweliette')).toBeInTheDocument();
    expect(screen.getByText('A short excerpt.')).toBeInTheDocument();
  });

  it('works without image, author or excerpt', () => {
    render(<ArticleCard article={article({image: null, author: null, excerpt: null})} />);

    expect(screen.queryByRole('img')).toBeNull();
    expect(document.querySelector('[data-placeholder]')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByText(/^By /)).toBeNull();
    expect(screen.getByRole('link', {name: 'Welcome'})).toBeInTheDocument();
  });

  it('uses the active language for the date and the byline', () => {
    render(
      <LocaleContext.Provider value={toAppLocale({language: 'PT_PT', country: 'PT'})}>
        <ArticleCard article={article()} />
      </LocaleContext.Provider>,
    );
    expect(screen.getByText('12 de novembro de 2026')).toBeInTheDocument();
    expect(screen.getByText('Por Jeweliette')).toBeInTheDocument();
  });
});

describe('ArticleTags', () => {
  it('lists tags after a visible label that also names the list', () => {
    render(<ArticleTags tags={['Guides', ' ', 'Rings']} />);
    const list = screen.getByRole('list', {name: 'Tags:'});
    expect(list).toHaveTextContent('Guides');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    // The label is shown on screen, outside the list itself.
    expect(list).not.toHaveTextContent('Tags:');
    expect(screen.getByText('Tags:')).toBeInTheDocument();
  });

  it('labels the tags in the active language', () => {
    render(
      <LocaleContext.Provider value={toAppLocale({language: 'FR', country: 'FR'})}>
        <ArticleTags tags={['Guides']} />
      </LocaleContext.Provider>,
    );
    expect(screen.getByRole('list', {name: 'Étiquettes :'})).toBeInTheDocument();
  });

  it('renders nothing without tags', () => {
    const {container} = render(<ArticleTags tags={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
