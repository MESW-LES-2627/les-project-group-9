import {describe, expect, it, vi} from 'vitest';
import {loader as cartLinesLoader} from '../../app/routes/cart.$lines';
import {loader as discountLoader} from '../../app/routes/discount.$code';
import {loader as pageLoader, meta as pageMeta} from '../../app/routes/pages.$handle';
import {loader as policyLoader, meta as policyMeta} from '../../app/routes/policies.$handle';
import {loader as policiesLoader} from '../../app/routes/policies._index';
import {loader as accountLoader, shouldRevalidate} from '../../app/routes/account';
import {loader as robotsLoader} from '../../app/routes/[robots.txt]';
import {createTranslator} from '~/lib/i18n';

const t = createTranslator('en');

/** Calls a route loader with loosely typed test arguments. */
function call<L extends (args: never) => unknown>(
  loader: L,
  args: {url?: string; params?: Record<string, string>; context?: unknown},
) {
  return loader({
    request: new Request(args.url ?? 'http://localhost/'),
    params: args.params ?? {},
    context: args.context ?? {},
  } as never) as ReturnType<L>;
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('Expected the loader to throw');
}

function fakeCart(createResult: unknown = {}) {
  return {
    create: vi.fn().mockResolvedValue(createResult),
    updateDiscountCodes: vi.fn().mockResolvedValue({cart: {id: 'gid://shopify/Cart/1'}}),
    setCartId: vi.fn().mockReturnValue(new Headers({'Set-Cookie': 'cart=1'})),
  };
}

describe('/cart/:lines', () => {
  it('redirects to the cart when no lines are given', async () => {
    const response = (await call(cartLinesLoader, {context: {cart: fakeCart()}})) as Response;
    expect(response.headers.get('Location')).toBe('/cart');
  });

  it('creates a cart with the lines and discount and redirects to checkout', async () => {
    const cart = fakeCart({cart: {id: 'gid://shopify/Cart/9', checkoutUrl: 'https://shop.test/checkout'}});

    const response = (await call(cartLinesLoader, {
      url: 'http://localhost/cart/11:1,22:3?discount=SPRING',
      params: {lines: '11:1,22:3'},
      context: {cart},
    })) as Response;

    expect(cart.create).toHaveBeenCalledWith({
      lines: [
        {merchandiseId: 'gid://shopify/ProductVariant/11', quantity: 1},
        {merchandiseId: 'gid://shopify/ProductVariant/22', quantity: 3},
      ],
      discountCodes: ['SPRING'],
    });
    expect(cart.setCartId).toHaveBeenCalledWith('gid://shopify/Cart/9');
    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe('https://shop.test/checkout');
    expect(response.headers.get('Set-Cookie')).toBe('cart=1');
  });

  it('answers 410 when the cart cannot be created', async () => {
    const cart = fakeCart({cart: null, errors: [{message: 'expired'}]});
    const error = await rejection(
      call(cartLinesLoader, {params: {lines: '11:1'}, context: {cart}}),
    );
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).status).toBe(410);
    expect(cart.create.mock.calls[0][0].discountCodes).toEqual([]);
  });

  it('fails when the new cart has no checkout URL', async () => {
    const cart = fakeCart({cart: {id: 'gid://shopify/Cart/9', checkoutUrl: null}});
    await expect(
      call(cartLinesLoader, {params: {lines: '11:1'}, context: {cart}}),
    ).rejects.toThrow('No checkout URL found');
  });
});

describe('/discount/:code', () => {
  it('applies the code and redirects to a same-site path with the other params', async () => {
    const cart = fakeCart();
    const response = (await call(discountLoader, {
      url: 'http://localhost/discount/SPRING?redirect=/products&utm=mail',
      params: {code: 'SPRING'},
      context: {cart},
    })) as Response;

    expect(cart.updateDiscountCodes).toHaveBeenCalledWith(['SPRING']);
    expect(response.status).toBe(303);
    expect(response.headers.get('Location')).toBe('/products?utm=mail');
    expect(response.headers.get('Set-Cookie')).toBe('cart=1');
  });

  it('ignores an external redirect target', async () => {
    const response = (await call(discountLoader, {
      url: 'http://localhost/discount/SPRING?return_to=//evil.test',
      params: {code: 'SPRING'},
      context: {cart: fakeCart()},
    })) as Response;
    expect(response.headers.get('Location')).toBe('/?');
  });

  it('redirects without touching the cart when no code is given', async () => {
    const cart = fakeCart();
    const response = (await call(discountLoader, {
      url: 'http://localhost/discount/',
      context: {cart},
    })) as Response;
    expect(response.headers.get('Location')).toBe('/?');
    expect(cart.updateDiscountCodes).not.toHaveBeenCalled();
  });
});

describe('/pages/:handle', () => {
  const page = {handle: 'about', id: 'gid://shopify/Page/1', title: 'About', body: '<p>Hi</p>'};

  it('returns the page', async () => {
    const query = vi.fn().mockResolvedValue({page});
    const result = await call(pageLoader, {
      url: 'http://localhost/pages/about',
      params: {handle: 'about'},
      context: {storefront: {query}},
    });
    expect(result).toEqual({page});
    expect(query.mock.calls[0][1]).toEqual({variables: {handle: 'about'}});
  });

  it('throws without a handle and answers 404 for an unknown page', async () => {
    const query = vi.fn().mockResolvedValue({page: null});
    await expect(call(pageLoader, {context: {storefront: {query}}})).rejects.toThrow(
      'Missing page handle',
    );
    const error = await rejection(
      call(pageLoader, {params: {handle: 'missing'}, context: {storefront: {query}}}),
    );
    expect((error as Response).status).toBe(404);
  });

  it('uses the page title, or a translated fallback, in the meta title', () => {
    expect(pageMeta({data: {page}, matches: []} as never)).toEqual([{title: 'About | Jeweliette'}]);
    expect(pageMeta({data: undefined, matches: []} as never)).toEqual([
      {title: `${t('meta.pageFallback')} | Jeweliette`},
    ]);
  });
});

describe('/policies/:handle', () => {
  const policy = {id: 'p1', handle: 'refund-policy', title: 'Refunds', body: '<p>30 days</p>', url: ''};

  it('queries only the camel-cased policy from the handle', async () => {
    const query = vi.fn().mockResolvedValue({shop: {refundPolicy: policy}});
    const result = await call(policyLoader, {
      params: {handle: 'refund-policy'},
      context: {storefront: {query, i18n: {language: 'FR'}}},
    });

    expect(result).toEqual({policy});
    expect(query.mock.calls[0][1].variables).toEqual({
      privacyPolicy: false,
      shippingPolicy: false,
      termsOfService: false,
      refundPolicy: true,
      language: 'FR',
    });
  });

  it('answers 404 without a handle or for an unknown policy', async () => {
    const query = vi.fn().mockResolvedValue({shop: {}});
    const missingHandle = await rejection(call(policyLoader, {context: {storefront: {query}}}));
    expect((missingHandle as Response).status).toBe(404);
    const unknown = await rejection(
      call(policyLoader, {params: {handle: 'nope'}, context: {storefront: {query, i18n: {}}}}),
    );
    expect((unknown as Response).status).toBe(404);
  });

  it('uses the policy title, or a translated fallback, in the meta title', () => {
    expect(policyMeta({data: {policy}, matches: []} as never)).toEqual([
      {title: 'Refunds | Jeweliette'},
    ]);
    expect(policyMeta({data: undefined, matches: []} as never)).toEqual([
      {title: `${t('meta.policyFallback')} | Jeweliette`},
    ]);
  });
});

describe('/policies', () => {
  it('lists only the policies the shop has', async () => {
    const privacy = {id: '1', title: 'Privacy', handle: 'privacy-policy'};
    const refund = {id: '2', title: 'Refunds', handle: 'refund-policy'};
    const query = vi.fn().mockResolvedValue({
      shop: {privacyPolicy: privacy, shippingPolicy: null, refundPolicy: refund},
    });
    expect(await call(policiesLoader, {context: {storefront: {query}}})).toEqual({
      policies: [privacy, refund],
    });
  });

  it('answers 404 when the shop has no policies', async () => {
    const query = vi.fn().mockResolvedValue({shop: null});
    const error = await rejection(call(policiesLoader, {context: {storefront: {query}}}));
    expect((error as Response).status).toBe(404);
  });
});

describe('/account layout loader', () => {
  it('returns the customer with no-store caching', async () => {
    const customer = {firstName: 'Ana'};
    const query = vi.fn().mockResolvedValue({data: {customer}});
    const result = (await call(accountLoader, {
      context: {customerAccount: {query, i18n: {language: 'PT_PT'}}},
    })) as unknown as {data: unknown; init: {headers: Record<string, string>}};

    expect(result.data).toEqual({customer});
    expect(result.init.headers['Cache-Control']).toBe('no-cache, no-store, must-revalidate');
    expect(query.mock.calls[0][1]).toEqual({variables: {language: 'PT_PT'}});
    expect(shouldRevalidate()).toBe(true);
  });

  it('throws when the customer cannot be loaded', async () => {
    const query = vi.fn().mockResolvedValue({data: {customer: null}});
    await expect(
      call(accountLoader, {context: {customerAccount: {query, i18n: {language: 'EN'}}}}),
    ).rejects.toThrow('Customer not found');
  });
});

describe('/robots.txt', () => {
  it('serves plain-text rules with the sitemap of the request origin', async () => {
    const response = call(robotsLoader, {url: 'https://shop.test/robots.txt'});
    expect(response.headers.get('Content-Type')).toBe('text/plain');
    expect(response.headers.get('Cache-Control')).toBe('max-age=86400');
    const body = await response.text();
    expect(body.startsWith('User-agent: *')).toBe(true);
    expect(body).toContain('Sitemap: https://shop.test/sitemap.xml');
    expect(body).toContain('Disallow: /account');
  });
});
