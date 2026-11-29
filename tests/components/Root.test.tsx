import {render, screen} from '@testing-library/react';
import {createRoutesStub, data} from 'react-router';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import App, {ErrorBoundary, links, loader, shouldRevalidate} from '~/root';
import {createTranslator} from '~/lib/i18n';

const t = createTranslator('en');

type LoaderArgs = Parameters<typeof loader>[0];
type RevalidateArgs = Parameters<typeof shouldRevalidate>[0];

function revalidate(args: {formMethod?: string; current: string; next: string}) {
  return shouldRevalidate({
    formMethod: args.formMethod,
    currentUrl: new URL(args.current),
    nextUrl: new URL(args.next),
  } as unknown as RevalidateArgs);
}

describe('root shouldRevalidate', () => {
  it('revalidates after mutations and same-URL navigations only', () => {
    expect(revalidate({formMethod: 'POST', current: 'http://x/a', next: 'http://x/b'})).toBe(true);
    expect(revalidate({current: 'http://x/a', next: 'http://x/a'})).toBe(true);
    expect(revalidate({formMethod: 'GET', current: 'http://x/a', next: 'http://x/b'})).toBe(false);
    expect(revalidate({current: 'http://x/a', next: 'http://x/a?b=1'})).toBe(false);
  });
});

describe('root links', () => {
  it('preconnects to Shopify and the font host and adds the icon', () => {
    const result = links();
    expect(result).toContainEqual({rel: 'preconnect', href: 'https://cdn.shopify.com'});
    expect(result.some((link) => link.rel === 'stylesheet' && link.href.startsWith('https://fonts.googleapis.com'))).toBe(true);
    expect(result.some((link) => link.rel === 'icon')).toBe(true);
  });
});

describe('root loader', () => {
  const env = {
    PUBLIC_STORE_DOMAIN: 'shop.myshopify.com',
    PUBLIC_STOREFRONT_ID: '1',
    PUBLIC_CHECKOUT_DOMAIN: 'checkout.test',
    PUBLIC_STOREFRONT_API_TOKEN: 'public-token',
  };

  function context(footer: Promise<unknown>) {
    const query = vi.fn((document: string) => {
      if (document.includes('query Footer')) return footer;
      // Hydrogen's getShopAnalytics query.
      if (document.includes('query ShopData')) {
        return Promise.resolve({
          shop: {id: 'gid://shopify/Shop/1'},
          localization: {language: {isoCode: 'FR'}, country: {currency: {isoCode: 'EUR'}}},
        });
      }
      return Promise.resolve({shop: {name: 'Jeweliette'}, menu: null});
    });
    return {
      storefront: {
        query,
        CacheLong: () => 'long',
        i18n: {language: 'FR', country: 'FR'},
      },
      customerAccount: {isLoggedIn: vi.fn().mockResolvedValue(false)},
      cart: {get: vi.fn().mockResolvedValue(null)},
      env,
    };
  }

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns the header, deferred data, locale and consent settings', async () => {
    const ctx = context(Promise.resolve({menu: {id: 'footer'}}));
    const result = await loader({context: ctx} as unknown as LoaderArgs);

    expect(result.header).toEqual({shop: {name: 'Jeweliette'}, menu: null});
    expect(result.publicStoreDomain).toBe('shop.myshopify.com');
    expect(result.locale.code).toBe('fr');
    expect(result.consent).toEqual({
      checkoutDomain: 'checkout.test',
      storefrontAccessToken: 'public-token',
      withPrivacyBanner: false,
      country: 'FR',
      language: 'FR',
    });
    await expect(result.footer).resolves.toEqual({menu: {id: 'footer'}});
    await expect(result.isLoggedIn).resolves.toBe(false);
    await expect(result.shop).resolves.toMatchObject({shopId: 'gid://shopify/Shop/1', hydrogenSubchannelId: '1'});
    expect(ctx.storefront.query).toHaveBeenCalledWith(expect.stringContaining('query Header'), {
      cache: 'long',
      variables: {headerMenuHandle: 'main-menu'},
    });
    expect(ctx.storefront.query).toHaveBeenCalledWith(expect.stringContaining('query Footer'), {
      cache: 'long',
      variables: {footerMenuHandle: 'footer'},
    });
  });

  it('logs a failed footer query and resolves it to null', async () => {
    const error = new Error('footer down');
    const result = await loader({context: context(Promise.reject(error))} as unknown as LoaderArgs);

    await expect(result.footer).resolves.toBeNull();
    expect(console.error).toHaveBeenCalledWith(error);
  });
});

describe('root ErrorBoundary', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function renderError(thrown: () => unknown) {
    const Stub = createRoutesStub([
      {
        path: '/',
        loader: () => {
          throw thrown();
        },
        Component: () => null,
        ErrorBoundary,
      },
    ]);
    render(<Stub initialEntries={['/']} />);
  }

  it('shows a not-found message for 404 responses', async () => {
    renderError(() => data('missing', {status: 404}));

    expect(await screen.findByRole('heading', {name: t('error.notFoundTitle')})).toBeInTheDocument();
    expect(screen.getByText(t('error.label', {status: 404}))).toBeInTheDocument();
    expect(screen.getByText(t('error.notFoundText'))).toBeInTheDocument();
    expect(screen.getByRole('link', {name: t('error.backHome')})).toHaveAttribute('href', '/');
  });

  it('shows a bad-request message for other 4xx responses', async () => {
    renderError(() => data('bad', {status: 400}));

    expect(await screen.findByRole('heading', {name: t('error.title')})).toBeInTheDocument();
    expect(screen.getByText(t('error.badRequestText'))).toBeInTheDocument();
  });

  it('hides thrown error details behind a generic 500 message and logs them', async () => {
    renderError(() => new Error('secret stack'));

    expect(await screen.findByText(t('error.unexpectedText'))).toBeInTheDocument();
    expect(screen.getByText(t('error.label', {status: 500}))).toBeInTheDocument();
    expect(screen.queryByText(/secret stack/)).not.toBeInTheDocument();
    expect(console.error).toHaveBeenCalled();
  });
});

describe('root App', () => {
  it('renders the matched child route', async () => {
    const Stub = createRoutesStub([
      {path: '/', Component: App, children: [{index: true, Component: () => <p>Child page</p>}]},
    ]);
    render(<Stub initialEntries={['/']} />);
    expect(await screen.findByText('Child page')).toBeInTheDocument();
  });
});
