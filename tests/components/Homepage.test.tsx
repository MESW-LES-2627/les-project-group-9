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
}));

vi.mock('~/components/product/ProductItem', () => ({
  ProductItem: ({
    product,
    featured,
  }: {
    product: {title: string};
    featured?: boolean;
  }) => (
    <p data-testid="product" data-featured={featured ? 'true' : undefined}>
      {product.title}
    </p>
  ),
}));

vi.mock('~/components/product/RecommendedProducts', () => ({
  RecommendedProducts: () => null,
}));

import Homepage, {loader, meta} from '~/routes/_index';
import {createTranslator} from '~/lib/i18n';

const t = createTranslator('en');

type LoaderArgs = Parameters<typeof loader>[0];

function image(altText: string | null) {
  return {id: `img-${altText}`, url: 'https://cdn.test/a.jpg', altText, width: 10, height: 10};
}

function product(id: string, featuredImage: unknown = image(`product ${id}`)) {
  return {id, title: `Piece ${id}`, featuredImage};
}

function collection(handle: string, overrides: Record<string, unknown> = {}) {
  return {
    __typename: 'Collection',
    id: `gid://shopify/Collection/${handle}`,
    title: `Title ${handle}`,
    handle,
    description: '',
    image: null,
    products: {nodes: [product(`${handle}-1`)]},
    ...overrides,
  };
}

describe('home loader', () => {
  function run(result: unknown) {
    const query = vi.fn().mockResolvedValue(result);
    return loader({context: {storefront: {query}}} as unknown as LoaderArgs);
  }

  it('picks the hero, featured and story collections from the content menu', async () => {
    const hero = collection('hero');
    const featured = collection('picks');
    const story = collection('story');
    const result = await run({
      contentMenu: {
        items: [
          {title: ' Hero ', resource: hero},
          {title: 'featured', resource: featured},
          {title: 'Story', resource: story},
          {title: 'Other', resource: {__typename: 'Page'}},
        ],
      },
      topSellingProducts: {nodes: [product('best')]},
      collections: {nodes: [hero]},
    });

    expect(result).toEqual({
      hero,
      story,
      topSellingProducts: [product('best')],
      featuredProducts: featured.products.nodes,
      featuredUrl: '/collections/picks',
      fallbackProducts: [product('best')],
      collections: [hero],
    });
  });

  it('falls back to best sellers when the menu is missing or links non-collections', async () => {
    const result = await run({
      contentMenu: {items: [{title: 'Hero', resource: {__typename: 'Page'}}]},
      topSellingProducts: {nodes: [product('best')]},
      collections: {nodes: []},
    });
    expect(result).toMatchObject({
      hero: null,
      story: null,
      featuredProducts: [product('best')],
      featuredUrl: '/collections/all',
    });

    const noMenu = await run({contentMenu: null, topSellingProducts: {nodes: []}, collections: {nodes: []}});
    expect(noMenu.hero).toBeNull();
  });

  it('has translated meta tags', () => {
    expect(meta({matches: []} as never)).toEqual([
      {title: t('meta.homeTitle')},
      {name: 'description', content: t('meta.homeDescription')},
    ]);
  });
});

describe('Homepage', () => {
  beforeEach(() => {
    mocks.loaderData = {};
  });

  it('links the hero and story to their collections and lists featured pieces', () => {
    const hero = collection('hero', {image: image('Hero photo')});
    const story = collection('story', {description: 'Our story', image: null});
    mocks.loaderData = {
      hero,
      story,
      topSellingProducts: [],
      featuredProducts: [product('1'), product('2')],
      featuredUrl: '/collections/picks',
      fallbackProducts: [],
      collections: [
        collection('rings', {image: image(null)}),
        collection('pearls', {products: {nodes: []}}),
      ],
    };

    render(<Homepage />);

    const heroLink = screen.getByRole('link', {name: t('home.exploreTitle', {title: 'Title hero'})});
    expect(heroLink).toHaveAttribute('href', '/collections/hero');
    expect(heroLink).toHaveClass('order-2');
    const heroSection = heroLink.closest('section');
    expect(heroSection).not.toBeNull();
    expect(
      within(heroSection as HTMLElement).getByRole('link', {
        name: t('home.exploreFeatured'),
      }),
    ).toHaveAttribute('href', '/collections/picks');
    expect(screen.getByRole('img', {name: 'Hero photo'})).toBeInTheDocument();
    // The story has no image of its own: its first product's image is used.
    expect(screen.getByRole('img', {name: 'product story-1'})).toBeInTheDocument();
    expect(screen.getByText('Our story')).toBeInTheDocument();
    const storyLink = screen.getByRole('link', {name: new RegExp(t('home.discoverCollection'))});
    expect(storyLink).toHaveAttribute('href', '/collections/story');
    const storySection = storyLink.closest('section');
    expect(storySection).toHaveAttribute('data-story');
    expect(storySection).toHaveClass('story-stage');
    expect(storySection?.querySelector('[data-story-media]')).toHaveClass('story-image');
    expect(storySection?.querySelectorAll('[data-story-rise]')).toHaveLength(4);
    expect(storySection?.querySelector('.story-spark')).toHaveAttribute('aria-hidden', 'true');
    const featuredProducts = screen.getAllByTestId('product');
    expect(featuredProducts).toHaveLength(2);
    expect(featuredProducts[0]).toHaveAttribute('data-featured', 'true');
    expect(featuredProducts[1]).not.toHaveAttribute('data-featured');
    expect(featuredProducts[0].closest('[data-landing-reveal]')).toHaveAttribute(
      'data-landing-reveal',
      '1',
    );
    for (const link of screen.getAllByRole('link', {name: t('home.viewAll')})) {
      expect(link).toHaveAttribute('href', '/collections/picks');
    }

    expect(
      screen.getByRole('link', {name: t('home.discoverEdit')}),
    ).toHaveAttribute('href', '#featured');
    expect(screen.getByRole('region', {name: t('home.coveted')})).toHaveAttribute(
      'id',
      'featured',
    );

    const collections = screen.getByRole('region', {name: t('home.exploreCollections')});
    // Image without alt text falls back to the collection title; no image shows the title.
    expect(within(collections).getByRole('img', {name: 'Title rings'})).toBeInTheDocument();
    expect(within(collections).getAllByText('Title pearls')).toHaveLength(2);
    expect(
      within(collections).getByRole('group', {name: t('home.exploreCollections')}),
    ).toHaveClass('overflow-x-auto', 'snap-x');
  });

  it('uses fallbacks when there are no hero, story, featured pieces or collections', () => {
    mocks.loaderData = {
      hero: null,
      story: null,
      topSellingProducts: [],
      featuredProducts: [],
      featuredUrl: '/collections/all',
      fallbackProducts: [product('a', image(null))],
      collections: [],
    };

    render(<Homepage />);

    expect(screen.getByRole('link', {name: t('home.exploreAll')})).toHaveAttribute('href', '/collections/all');
    expect(screen.getAllByRole('img', {name: t('home.heroAlt')})).toHaveLength(1);
    expect(screen.getByRole('img', {name: t('home.storyAlt')})).toBeInTheDocument();
    expect(screen.getByText(t('home.editFallback'))).toBeInTheDocument();
    expect(screen.getByText(t('home.storyText'))).toBeInTheDocument();
    expect(screen.getByRole('heading', {name: t('home.emptyTitle')})).toBeInTheDocument();
    expect(screen.queryByRole('region', {name: t('home.exploreCollections')})).not.toBeInTheDocument();
  });

  it('renders no images when nothing has one', () => {
    mocks.loaderData = {
      hero: null,
      story: null,
      topSellingProducts: [],
      featuredProducts: [],
      featuredUrl: '/collections/all',
      fallbackProducts: [],
      collections: [],
    };

    render(<Homepage />);

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});
