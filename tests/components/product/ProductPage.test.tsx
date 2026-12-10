import type {ReactNode} from 'react';
import {render, screen, within} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({
  loaderData: {} as unknown,
  loadProductReviews: vi.fn(),
  tryOnSection: vi.fn(),
  productForm: vi.fn(),
}));

vi.mock('react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router')>();
  return {
    ...actual,
    Link: ({children, to, className}: {children?: ReactNode; to: string; className?: string}) => (
      <a href={to} className={className}>
        {children}
      </a>
    ),
    // Loader promises are replaced by plain values in these tests.
    Await: ({resolve, children}: {resolve: unknown; children: (value: unknown) => ReactNode}) => (
      <>{children(resolve)}</>
    ),
    useLoaderData: () => mocks.loaderData,
  };
});

vi.mock('@shopify/hydrogen', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shopify/hydrogen')>();
  return {
    ...actual,
    Analytics: {ProductView: () => null},
    useOptimisticVariant: <T,>(variant: T) => variant,
    useSelectedOptionInUrlParam: () => {},
    getAdjacentAndFirstAvailableVariants: () => [],
    getProductOptions: () => [],
  };
});

vi.mock('~/lib/ratings/product-reviews.server', () => ({
  loadProductReviews: mocks.loadProductReviews,
}));

// Child components have their own tests.
vi.mock('~/components/product/ProductGallery', () => ({ProductGallery: () => <div data-testid="gallery" />}));
vi.mock('~/components/product/ProductPrice', () => ({ProductPrice: () => <div data-testid="price" />}));
vi.mock('~/components/product/ProductForm', () => ({
  ProductForm: (props: {isRing: boolean; purchaseBar?: boolean}) => {
    mocks.productForm(props);
    return <div data-testid="form" />;
  },
}));
vi.mock('~/components/product/AllergenBadge', () => ({AllergenBadge: () => null}));
vi.mock('~/components/product/FavoriteButton', () => ({FavoriteButton: () => null}));
vi.mock('~/components/product/FittingRoomButton', () => ({
  FittingRoomButton: ({canTryOn}: {canTryOn: boolean}) => <output data-testid="can-try-on">{String(canTryOn)}</output>,
}));
vi.mock('~/components/product/TryOnSection', () => ({
  TryOnSection: (props: {isMobile: boolean}) => {
    mocks.tryOnSection(props);
    return <div data-testid="try-on" />;
  },
}));
vi.mock('~/components/product/ProductReviews', () => ({
  ProductReviews: ({view}: {view: string}) => <p data-testid="reviews">{view}</p>,
  ProductReviewsLoading: () => null,
}));
vi.mock('~/components/product/ProductItem', () => ({
  ProductItem: ({product}: {product: {title: string}}) => <p data-testid="related">{product.title}</p>,
}));

import Product, {loader, meta} from '~/routes/products.$handle';
import {createTranslator} from '~/lib/i18n';

const t = createTranslator('en');

type LoaderArgs = Parameters<typeof loader>[0];

function variant(overrides: Record<string, unknown> = {}) {
  return {
    id: 'gid://shopify/ProductVariant/1',
    title: 'Gold',
    price: {amount: '40.0', currencyCode: 'EUR'},
    compareAtPrice: null,
    image: null,
    selectedOptions: [{name: 'Color', value: 'Gold'}],
    tryOnOverlay: null,
    tryOnSize: null,
    ...overrides,
  };
}

function material(handle: string, label: string) {
  return {handle, fields: [{key: 'label', value: label}]};
}

function product(overrides: Record<string, unknown> = {}) {
  return {
    id: 'gid://shopify/Product/1',
    title: 'Halo hoops',
    handle: 'halo-hoops',
    vendor: 'Jeweliette',
    description: 'Plain description',
    descriptionHtml: '<p>Hand finished.</p>',
    seo: {title: null, description: null},
    productType: 'Earrings',
    category: {name: 'Earrings'},
    metal: {value: '["Gold"]'},
    gemstone: {value: 'null'},
    gemColor: null,
    allergens: null,
    options: [{name: 'Color', optionValues: [{name: 'Gold'}, {name: 'Silver'}]}],
    jewelryMaterial: {
      references: {nodes: [material('gold-plated', 'Gold-plated'), material('silver-plated', 'Silver-plated')]},
    },
    watchMaterial: null,
    media: {nodes: []},
    images: {nodes: []},
    collections: {nodes: [{handle: 'hoops', title: 'Hoops'}]},
    selectedOrFirstAvailableVariant: variant(),
    ...overrides,
  };
}

describe('product loader', () => {
  function args(url: string, query: ReturnType<typeof vi.fn>, handle: string | null = 'halo-hoops') {
    return {
      request: new Request(url, {headers: {'user-agent': 'iPhone'}}),
      params: {handle: handle ?? undefined},
      context: {storefront: {query}, env: {}, withCache: vi.fn()},
    } as unknown as LoaderArgs;
  }

  beforeEach(() => {
    mocks.loadProductReviews.mockReset();
    mocks.loadProductReviews.mockResolvedValue('reviews');
  });

  it('loads the product with the selected options and defers reviews and recommendations', async () => {
    const item = product();
    const query = vi
      .fn()
      .mockResolvedValueOnce({product: item})
      .mockResolvedValueOnce({productRecommendations: [{id: 'r'}]});

    const result = await loader(args('http://localhost/products/halo-hoops?Color=Gold', query));

    expect(result.product).toBe(item);
    expect(result.isMobile).toBe(true);
    expect(query.mock.calls[0][1].variables).toEqual({
      handle: 'halo-hoops',
      selectedOptions: [{name: 'Color', value: 'Gold'}],
    });
    await expect(result.recommendations).resolves.toEqual([{id: 'r'}]);
    await expect(result.reviews).resolves.toBe('reviews');
    expect(mocks.loadProductReviews).toHaveBeenCalledWith(expect.objectContaining({productId: item.id}));
  });

  it('leaves the personalization charge product out of the recommendations', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({product: product()})
      .mockResolvedValueOnce({
        productRecommendations: [
          {id: 'r', tags: []},
          {id: 'charge', tags: ['personalization-addon']},
        ],
      });

    const result = await loader(args('http://localhost/products/halo-hoops', query));

    await expect(result.recommendations).resolves.toEqual([{id: 'r', tags: []}]);
  });

  it('resolves recommendations to an empty list when missing or failing', async () => {
    const missing = vi.fn().mockResolvedValueOnce({product: product()}).mockResolvedValueOnce({});
    await expect((await loader(args('http://localhost/products/halo-hoops', missing))).recommendations).resolves.toEqual([]);

    const failing = vi.fn().mockResolvedValueOnce({product: product()}).mockRejectedValueOnce(new Error('x'));
    await expect((await loader(args('http://localhost/products/halo-hoops', failing))).recommendations).resolves.toEqual([]);
  });

  it('returns only approved care content, looking up the fallback after the deferred queries (US-077)', async () => {
    const draft = {
      type: 'jeweliette_care_profile',
      handle: 'draft-profile',
      cleaning: {value: 'Unapproved cleaning advice.'},
      approved: {value: 'false'},
    };
    const query = vi
      .fn()
      .mockResolvedValueOnce({product: product({careProfile: {reference: draft}})})
      .mockResolvedValueOnce({productRecommendations: []})
      .mockResolvedValueOnce({metaobjects: {nodes: [draft]}});

    const result = await loader(args('http://localhost/products/halo-hoops', query));

    expect(result.care).toEqual({status: 'contact'});
    expect(JSON.stringify(result.care)).not.toContain('Unapproved');
    expect(query.mock.calls[2][1].variables).toEqual({type: 'jeweliette_care_profile', first: 25});
  });

  it('parses the story sections and drops those that cannot be shown (US-079)', async () => {
    const storySections = {
      references: {
        nodes: [
          {id: 'gid://shopify/Metaobject/7', type: 'jeweliette_product_story_section', layout: {value: 'text'}, heading: {value: 'Intro'}},
          {id: 'gid://shopify/Metaobject/8', type: 'jeweliette_product_story_section', layout: {value: 'wide_image'}},
        ],
      },
    };
    const query = vi
      .fn()
      .mockResolvedValueOnce({product: product({storySections})})
      .mockResolvedValueOnce({productRecommendations: []});

    const result = await loader(args('http://localhost/products/halo-hoops', query));

    expect(result.story.map((section) => section.id)).toEqual(['gid://shopify/Metaobject/7']);
    expect(query.mock.calls[0][0]).toContain('story_sections');
  });

  it('returns no story without the metafield, so the standard page is used', async () => {
    const query = vi.fn().mockResolvedValueOnce({product: product()}).mockResolvedValueOnce({productRecommendations: []});
    expect((await loader(args('http://localhost/products/halo-hoops', query))).story).toEqual([]);
  });

  it('fails without a handle and answers 404 for an unknown product', async () => {
    const query = vi.fn().mockResolvedValue({product: null});
    await expect(loader(args('http://localhost/products/', query, null))).rejects.toThrow(
      'Expected product handle to be defined',
    );
    await expect(loader(args('http://localhost/products/nope', query, 'nope'))).rejects.toMatchObject({status: 404});
  });
});

describe('product meta', () => {
  it('uses the SEO description, then the plain description, then nothing', () => {
    const withSeo = meta({data: {product: product({seo: {description: 'SEO text'}})}, matches: []} as never);
    expect(withSeo).toEqual([
      {title: 'Halo hoops | Jeweliette'},
      {name: 'description', content: 'SEO text'},
      {rel: 'canonical', href: '/products/halo-hoops'},
    ]);

    const plain = meta({data: {product: product()}, matches: []} as never);
    expect(plain[1]).toEqual({name: 'description', content: 'Plain description'});

    const none = meta({data: undefined, matches: []} as never);
    expect(none[0]).toEqual({title: `${t('meta.productFallback')} | Jeweliette`});
    expect(none[1]).toEqual({name: 'description', content: ''});
  });
});

describe('product page', () => {
  beforeEach(() => {
    mocks.tryOnSection.mockReset();
    mocks.productForm.mockReset();
  });

  function renderProduct(item: ReturnType<typeof product>, extra: Record<string, unknown> = {}) {
    mocks.loaderData = {
      product: item,
      customization: null,
      recommendations: [],
      reviews: 'no reviews',
      isMobile: false,
      care: {status: 'contact'},
      story: [],
      ...extra,
    };
    render(<Product />);
  }

  it('shows the breadcrumb, description, details, shipping and the materials of the selected color', () => {
    renderProduct(product(), {
      recommendations: Array.from({length: 5}, (_, index) => ({id: String(index), title: `Related ${index}`})),
    });

    const breadcrumb = screen.getByRole('navigation', {name: t('product.breadcrumb')});
    expect(within(breadcrumb).getByRole('link', {name: 'Hoops'})).toHaveAttribute('href', '/collections/hoops');
    expect(within(breadcrumb).getByText('Halo hoops')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', {level: 1, name: 'Halo hoops'})).toBeInTheDocument();

    expect(screen.getByText(t('product.description'))).toBeInTheDocument();
    expect(screen.getByText('Hand finished.')).toBeInTheDocument();

    // Empty and sentinel metafield values are left out of the details list.
    expect(screen.getByText(t('product.detail.type'))).toBeInTheDocument();
    expect(screen.getByText(t('product.detail.metal'))).toBeInTheDocument();
    expect(screen.queryByText(t('product.detail.gemstone'))).not.toBeInTheDocument();

    expect(screen.getByText(t('product.shippingText'))).toBeInTheDocument();
    expect(screen.getByText('Gold-plated')).toBeInTheDocument();
    expect(screen.queryByText('Silver-plated')).not.toBeInTheDocument();

    expect(screen.getByTestId('reviews')).toHaveTextContent('no reviews');
    expect(screen.getByRole('heading', {name: t('product.related')})).toBeInTheDocument();
    expect(screen.getAllByTestId('related')).toHaveLength(4);
    expect(screen.getByTestId('can-try-on')).toHaveTextContent('false');
    expect(screen.queryByTestId('try-on')).not.toBeInTheDocument();
    expect(mocks.productForm).toHaveBeenCalledWith(expect.objectContaining({isRing: false}));
  });

  it('offers try-on when the selected variant has an overlay', () => {
    renderProduct(
      product({
        selectedOrFirstAvailableVariant: variant({
          tryOnOverlay: {reference: {image: {url: 'https://cdn.test/overlay.png'}}},
        }),
      }),
      {isMobile: true},
    );

    expect(screen.getByTestId('try-on')).toBeInTheDocument();
    expect(screen.getByTestId('can-try-on')).toHaveTextContent('true');
    expect(mocks.tryOnSection).toHaveBeenCalledWith(expect.objectContaining({isMobile: true}));
  });

  it('leaves out the optional sections when the product has no data for them', () => {
    renderProduct(
      product({
        category: {name: 'Rings'},
        collections: {nodes: []},
        descriptionHtml: '<p> </p>',
        productType: '',
        metal: null,
        jewelryMaterial: null,
        options: [],
      }),
    );

    expect(screen.queryByRole('link', {name: 'Hoops'})).not.toBeInTheDocument();
    expect(screen.queryByText(t('product.description'))).not.toBeInTheDocument();
    expect(screen.queryByText(t('product.details'))).not.toBeInTheDocument();
    expect(screen.queryByText(t('product.materials'))).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', {name: t('product.related')})).not.toBeInTheDocument();
    expect(mocks.productForm).toHaveBeenCalledWith(expect.objectContaining({isRing: true}));
    // The care section is always there: without approved content it asks to contact the store.
    expect(screen.getByText(t('product.care.title'))).toBeInTheDocument();
    expect(screen.getByText(t('product.care.contact'))).toBeInTheDocument();
  });

  it('shows the approved care profile from the loader after the other sections (US-077)', () => {
    renderProduct(product(), {
      care: {
        status: 'profile',
        profile: {
          handle: 'plated-steel',
          materials: ['Stainless steel'],
          sections: [{key: 'cleaning', paragraphs: ['Wipe with a soft, dry cloth.']}],
          waterGuidance: null,
        },
      },
    });

    const care = screen.getByText(t('product.care.title')).closest('details') as HTMLElement;
    expect(within(care).getByText('Wipe with a soft, dry cloth.')).toBeInTheDocument();
    const materials = screen.getByText(t('product.materials')).closest('details') as HTMLElement;
    expect(materials.compareDocumentPosition(care) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('product page story layout (US-079)', () => {
  beforeEach(() => {
    mocks.productForm.mockReset();
  });

  const textSection = (id: string, heading: string, variantIds: string[] = []) => ({
    id,
    layout: 'text',
    heading,
    paragraphs: ['Merchant text.'],
    image: null,
    caption: null,
    variantIds,
  });

  function renderWith(item: ReturnType<typeof product>, story: unknown[]) {
    mocks.loaderData = {
      product: item,
      customization: null,
      recommendations: [],
      reviews: 'no reviews',
      isMobile: false,
      care: {status: 'contact'},
      story,
    };
    return render(<Product />);
  }

  it('keeps the standard page without editorial content: accordions in the panel, no story, no bar', () => {
    const {container} = renderWith(product(), []);

    expect(screen.queryByRole('region', {name: t('product.story.label')})).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', {name: t('product.detailsAndCare')})).not.toBeInTheDocument();
    const panel = container.querySelector('[data-selected-variant-id]') as HTMLElement;
    expect(within(panel).getByText(t('product.description'))).toBeInTheDocument();
    expect(panel.className).toContain('lg:sticky');
    expect(mocks.productForm).toHaveBeenCalledWith(expect.objectContaining({purchaseBar: false}));
  });

  it('shows the story after the panel and moves the accordions to the Details & care band', () => {
    const {container} = renderWith(product(), [textSection('a', 'Introduction')]);

    const panel = container.querySelector('[data-selected-variant-id]') as HTMLElement;
    const story = screen.getByRole('region', {name: t('product.story.label')});
    const band = screen.getByRole('heading', {name: t('product.detailsAndCare')}).closest('section') as HTMLElement;

    expect(within(story).getByRole('heading', {name: 'Introduction'})).toBeInTheDocument();
    // Phones read gallery → purchase → story → details band.
    expect(panel.compareDocumentPosition(story) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(story.compareDocumentPosition(band) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(panel).queryByText(t('product.description'))).not.toBeInTheDocument();
    expect(within(band).getByText(t('product.description'))).toBeInTheDocument();
    expect(within(band).getByText(t('product.care.title'))).toBeInTheDocument();
    expect(panel.className).toContain('rail-pinned:sticky');
    expect(mocks.productForm).toHaveBeenCalledWith(expect.objectContaining({purchaseBar: true}));
  });

  it('shows sections of the selected variant only, alongside the generic ones', () => {
    const story = [
      textSection('generic', 'For every finish'),
      textSection('gold', 'Gold only', ['gid://shopify/ProductVariant/1']),
      textSection('silver', 'Silver only', ['gid://shopify/ProductVariant/2']),
    ];
    renderWith(product(), story);

    expect(screen.getByRole('heading', {name: 'For every finish'})).toBeInTheDocument();
    expect(screen.getByRole('heading', {name: 'Gold only'})).toBeInTheDocument();
    expect(screen.queryByRole('heading', {name: 'Silver only'})).not.toBeInTheDocument();
  });

  it('keeps the story layout when the selected variant has no section of its own', () => {
    renderWith(product({selectedOrFirstAvailableVariant: variant({id: 'gid://shopify/ProductVariant/3'})}), [
      textSection('gold', 'Gold only', ['gid://shopify/ProductVariant/1']),
    ]);

    expect(screen.queryByRole('heading', {name: 'Gold only'})).not.toBeInTheDocument();
    expect(screen.getByRole('heading', {name: t('product.detailsAndCare')})).toBeInTheDocument();
  });

  it('shows the availability of the selected variant under the price', () => {
    renderWith(product({selectedOrFirstAvailableVariant: variant({availableForSale: true})}), []);
    expect(document.querySelector('[data-availability="in-stock"]')).toHaveTextContent(t('product.inStock'));
  });

  it('shows Sold out for an unavailable variant', () => {
    renderWith(product({selectedOrFirstAvailableVariant: variant({availableForSale: false})}), [
      textSection('a', 'Introduction'),
    ]);
    expect(document.querySelector('[data-availability="sold-out"]')).toHaveTextContent(t('product.soldOut'));
  });
});
