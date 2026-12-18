import type {ReactNode} from 'react';
import {parseSafeHtml} from '~/lib/safe-html';
import {hasHtmlContent} from '~/lib/html';
import {render, screen, within} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({
  loaderData: {} as unknown,
  loadProductReviews: vi.fn(),
  tryOnButton: vi.fn(),
  productForm: vi.fn(),
  gallery: vi.fn(),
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
    getAdjacentAndFirstAvailableVariants: () => [],
    getProductOptions: () => [],
  };
});

vi.mock('~/lib/ratings/product-reviews.server', () => ({
  loadProductReviews: mocks.loadProductReviews,
}));

// Child components have their own tests.
vi.mock('~/components/product/ProductMediaGallery', () => ({
  ProductMediaGallery: (props: unknown) => {
    mocks.gallery(props);
    return <div data-testid="gallery" />;
  },
}));
vi.mock('~/components/product/ProductPrice', () => ({ProductPrice: () => <div data-testid="price" />}));
vi.mock('~/components/product/ProductForm', () => ({
  // Renders what the page hands it beside and under Add to bag (US-079).
  ProductForm: (props: {isRing: boolean; besideAdd?: ReactNode; secondaryActions?: Array<{key: string; node: ReactNode}>}) => {
    mocks.productForm(props);
    return (
      <div data-testid="form">
        {props.besideAdd}
        {props.secondaryActions?.map((action) => <div key={action.key}>{action.node}</div>)}
      </div>
    );
  },
}));
vi.mock('~/components/product/AllergenBadge', () => ({AllergenBadge: () => null}));
vi.mock('~/components/product/FavoriteButton', () => ({FavoriteButton: () => null}));
vi.mock('~/components/product/FittingRoomButton', () => ({
  FittingRoomButton: ({canTryOn, variant}: {canTryOn: boolean; variant?: string}) => (
    <output data-testid="can-try-on" data-variant={variant}>
      {String(canTryOn)}
    </output>
  ),
}));
vi.mock('~/components/product/TryOnButton', () => ({
  TryOnButton: (props: {isMobile: boolean}) => {
    mocks.tryOnButton(props);
    return <div data-testid="try-on" />;
  },
}));
vi.mock('~/components/product/ProductReviews', () => ({
  ProductReviews: ({view}: {view: string}) => <p data-testid="reviews">{view}</p>,
  ProductReviewsLoading: () => null,
  ProductRatingLink: ({href}: {href: string}) => (
    <a href={href} data-testid="rating">
      rating
    </a>
  ),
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

  it('passes the review list state from the URL to the reviews, never to the product options (US-061)', async () => {
    const query = vi.fn().mockResolvedValueOnce({product: product()}).mockResolvedValueOnce({});

    await loader(
      args('http://localhost/products/halo-hoops?Color=Gold&review_sort=highest&review_rating=4&review_page=2', query),
    );

    expect(mocks.loadProductReviews).toHaveBeenCalledWith(
      expect.objectContaining({query: {sort: 'highest', rating: 4, page: 2}}),
    );
    expect(query.mock.calls[0][1].variables.selectedOptions).toEqual([{name: 'Color', value: 'Gold'}]);
  });

  it('sanitizes the description on the server and returns nodes, never raw HTML (US-079)', async () => {
    const item = product({
      descriptionHtml: '<p onclick="steal()">Hand <strong>finished</strong>.</p><script>alert(1)</script>',
    });
    const query = vi.fn().mockResolvedValueOnce({product: item}).mockResolvedValueOnce({});

    const {description} = await loader(args('http://localhost/products/halo-hoops', query));

    expect(description).toEqual([
      {
        type: 'element',
        tag: 'p',
        attrs: {},
        children: [
          {type: 'text', text: 'Hand '},
          {type: 'element', tag: 'strong', attrs: {}, children: [{type: 'text', text: 'finished'}]},
          {type: 'text', text: '.'},
        ],
      },
    ]);
    expect(JSON.stringify(description)).not.toMatch(/script|onclick/);
  });

  it('returns no description nodes for an empty description', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({product: product({descriptionHtml: '<p> </p>'})})
      .mockResolvedValueOnce({});

    const {description} = await loader(args('http://localhost/products/halo-hoops', query));

    expect(description).toEqual([]);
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
    mocks.tryOnButton.mockReset();
    mocks.productForm.mockReset();
    mocks.gallery.mockReset();
  });

  function renderProduct(item: ReturnType<typeof product>, extra: Record<string, unknown> = {}) {
    mocks.loaderData = {
      product: item,
      // As the loader does: sanitized on the server, rendered as nodes.
      description: hasHtmlContent(item.descriptionHtml) ? parseSafeHtml(item.descriptionHtml) : [],
      customization: null,
      recommendations: [],
      reviews: 'no reviews',
      isMobile: false,
      care: {status: 'contact'},
      ...extra,
    };
    render(<Product />);
  }

  it('gives the gallery the selected colour and the first colour as the 3D default (US-012)', () => {
    renderProduct(product({selectedOrFirstAvailableVariant: variant({selectedOptions: [{name: 'Color', value: 'Silver'}]})}));
    expect(mocks.gallery).toHaveBeenLastCalledWith(
      expect.objectContaining({selectedColor: 'Silver', defaultColor: 'Gold'}),
    );
  });

  it('gives the gallery no 3D colour for a product without a colour option (US-012)', () => {
    renderProduct(
      product({
        options: [{name: 'Size', optionValues: [{name: '5'}, {name: '6'}]}],
        selectedOrFirstAvailableVariant: variant({selectedOptions: [{name: 'Size', value: '5'}]}),
      }),
    );
    expect(mocks.gallery).toHaveBeenLastCalledWith(
      expect.objectContaining({selectedColor: null, defaultColor: null}),
    );
  });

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
    // The selected colour's materials: in the Materials section and as the
    // short descriptor under the title (US-079).
    const materials = screen.getByText(t('product.materials')).closest('details');
    expect(materials).not.toBeNull();
    expect(within(materials as HTMLElement).getByText('Gold-plated')).toBeInTheDocument();
    expect(screen.getByText('Gold-plated', {selector: 'p'})).toBeInTheDocument();
    expect(screen.queryByText('Silver-plated')).not.toBeInTheDocument();

    expect(screen.getByTestId('reviews')).toHaveTextContent('no reviews');
    expect(screen.getByRole('heading', {name: t('product.related')})).toBeInTheDocument();
    expect(screen.getAllByTestId('related')).toHaveLength(4);
    // Without a try-on overlay there is neither try-on nor a fitting room action.
    expect(screen.queryByTestId('can-try-on')).not.toBeInTheDocument();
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

    // Try on and the fitting room are secondary actions under Add to bag (US-079).
    expect(screen.getByTestId('try-on')).toBeInTheDocument();
    expect(screen.getByTestId('can-try-on')).toHaveTextContent('true');
    expect(screen.getByTestId('can-try-on')).toHaveAttribute('data-variant', 'action');
    expect(mocks.tryOnButton).toHaveBeenCalledWith(expect.objectContaining({isMobile: true}));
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
    expect(screen.queryByRole('heading', {name: t('product.about')})).not.toBeInTheDocument();
    // An empty product type falls back to the Shopify category (US-079); the
    // other empty facts stay out.
    const details = screen.getByText(t('product.details')).closest('details') as HTMLElement;
    expect(within(details).getByText(t('product.detail.type'))).toBeInTheDocument();
    expect(within(details).getByText('Rings')).toBeInTheDocument();
    expect(within(details).queryByText(t('product.detail.metal'))).not.toBeInTheDocument();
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
