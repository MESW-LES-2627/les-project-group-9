import type {ReactNode} from 'react';
import {act, render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {createRoutesStub} from 'react-router';
import {beforeEach, describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({
  favorites: [] as string[],
  fittingRoom: [] as string[],
  publish: vi.fn(),
}));

// Hydrogen's analytics and cart hooks need providers the stub router does not
// have; replace them with plain versions.
vi.mock('@shopify/hydrogen', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shopify/hydrogen')>();
  const CartForm = Object.assign(
    ({children}: {children: ReactNode | ((fetcher: {state: string}) => ReactNode)}) => (
      <form onSubmit={(event) => event.preventDefault()}>
        {typeof children === 'function' ? children({state: 'idle'}) : children}
      </form>
    ),
    {ACTIONS: actual.CartForm.ACTIONS},
  );
  return {
    ...actual,
    CartForm,
    Image: ({alt}: {alt?: string}) => <img alt={alt ?? ''} />,
    useOptimisticCart: <T,>(cart: T) => cart,
    useAnalytics: () => ({publish: mocks.publish, shop: null, cart: null, prevCart: null}),
  };
});

vi.mock('~/lib/favorites', () => ({useFavorites: () => ({ids: mocks.favorites})}));
vi.mock('~/lib/fitting-room', () => ({useFittingRoom: () => ({ids: mocks.fittingRoom})}));

import {PageLayout} from '~/components/layout/PageLayout';
import {createTranslator} from '~/lib/i18n';
import type {PredictiveSearchReturn} from '~/lib/search';

const t = createTranslator('en');
const DOMAIN = 'jeweliette.myshopify.com';

function header(menu: unknown = null) {
  return {
    shop: {
      id: 'gid://shopify/Shop/1',
      name: 'Jeweliette',
      description: null,
      primaryDomain: {url: 'https://jeweliette.test'},
      brand: null,
    },
    menu,
  } as never;
}

const MENU = {
  id: 'menu',
  items: [
    {id: 'a', title: 'Rings', url: `https://${DOMAIN}/pt/collections/rings`, items: []},
    {id: 'b', title: 'No url', url: null, items: []},
  ],
};

const FOOTER_MENU = {
  id: 'footer',
  items: [
    {id: 'f1', title: 'Privacy', url: 'https://jeweliette.test/policies/privacy-policy', items: []},
    {id: 'f2', title: 'Instagram', url: 'https://instagram.com/jeweliette', items: []},
    {id: 'f3', title: 'Search', url: 'https://jeweliette.test/search', items: []},
    {id: 'f4', title: 'Empty', url: null, items: []},
  ],
};

function cartWith(totalQuantity: number) {
  return {
    id: 'gid://shopify/Cart/1',
    checkoutUrl: 'https://checkout.test',
    totalQuantity,
    lines: {nodes: []},
    cost: {subtotalAmount: {amount: '0', currencyCode: 'EUR'}},
    discountCodes: [],
    appliedGiftCards: [],
  } as never;
}

function predictive(term: string, products: unknown[]): PredictiveSearchReturn {
  return {
    type: 'predictive',
    term,
    result: {
      total: products.length,
      items: {articles: [], collections: [], pages: [], queries: [], products: products as never},
    },
  };
}

const RING = {
  __typename: 'Product',
  id: 'gid://shopify/Product/1',
  title: 'Halo ring',
  handle: 'halo-ring',
  trackingParameters: null,
  selectedOrFirstAvailableVariant: {
    id: 'v1',
    image: null,
    price: {amount: '40.0', currencyCode: 'EUR'},
  },
};

function renderLayout({
  menu = MENU,
  footerMenu = FOOTER_MENU as unknown,
  cart = Promise.resolve(cartWith(2)),
}: {menu?: unknown; footerMenu?: unknown; cart?: Promise<unknown>} = {}) {
  const searches: string[] = [];
  // Stable promises, like the root loader's: a new promise per render would
  // re-suspend <Await> and drop the predictive search fetcher's data.
  const footer = Promise.resolve({menu: footerMenu} as never);
  const isLoggedIn = Promise.resolve(true);
  const Stub = createRoutesStub([
    {
      path: '/',
      Component: () => (
        <PageLayout
          cart={cart as never}
          footer={footer}
          header={header(menu)}
          isLoggedIn={isLoggedIn}
          publicStoreDomain={DOMAIN}
        >
          <p>Page body</p>
        </PageLayout>
      ),
    },
    {
      path: '/search',
      loader: ({request}) => {
        const q = new URL(request.url).searchParams.get('q') ?? '';
        searches.push(q);
        return predictive(q, q.startsWith('ring') ? [RING] : []);
      },
      Component: () => <p>Search page</p>,
    },
  ]);
  render(<Stub initialEntries={['/']} />);
  return {searches};
}

/** Finds a panel by its heading, also when it is closed (a hidden label gives no accessible name). */
function dialog(name: string): HTMLElement {
  const match = screen
    .getAllByRole('dialog', {hidden: true})
    .find((element) => document.getElementById(element.getAttribute('aria-labelledby') ?? '')?.textContent === name);
  if (!match) throw new Error(`No panel named ${name}`);
  return match;
}

// <Link prefetch="viewport"> (empty cart) observes visibility; jsdom has no IntersectionObserver.
class NoopIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', NoopIntersectionObserver);
  mocks.favorites = [];
  mocks.fittingRoom = [];
  mocks.publish.mockReset();
});

describe('PageLayout', () => {
  it('renders the header, main content and footer with the shop menus', async () => {
    renderLayout();

    expect(await screen.findByText('Page body')).toBeInTheDocument();
    expect(screen.getByRole('link', {name: t('nav.skipToContent')})).toHaveAttribute('href', '#main-content');
    expect(screen.getByRole('link', {name: t('nav.homeOf', {shop: 'Jeweliette'})})).toHaveAttribute('href', '/');

    const main = screen.getByRole('navigation', {name: t('nav.main')});
    // Shop URLs lose their domain and language folder; items without a URL are skipped.
    expect(within(main).getByRole('link', {name: 'Rings'})).toHaveAttribute('href', '/collections/rings');
    expect(within(main).queryByText('No url')).not.toBeInTheDocument();

    const footer = await screen.findByRole('contentinfo');
    expect(within(footer).getByRole('link', {name: 'Privacy'})).toHaveAttribute('href', '/policies/privacy-policy');
    const external = within(footer).getByRole('link', {name: 'Instagram'});
    expect(external).toHaveAttribute('target', '_blank');
    expect(external).toHaveAttribute('rel', 'noopener noreferrer');
    expect(within(footer).getByRole('button', {name: t('nav.search')})).toBeInTheDocument();
    expect(within(footer).getByRole('link', {name: t('footer.journal')})).toBeInTheDocument();
    expect(within(footer).getByRole('textbox', {name: t('footer.email')})).toBeDisabled();
  });

  it('uses the translated fallback menu when Shopify returns none', async () => {
    renderLayout({menu: null, footerMenu: null});

    const main = await screen.findByRole('navigation', {name: t('nav.main')});
    // US-076 / BUG-001: Trending opens its own page, not the home page.
    expect(within(main).getByRole('link', {name: t('menu.trending')})).toHaveAttribute(
      'href',
      '/trending',
    );
    expect(within(main).getByRole('link', {name: t('menu.jewelry')})).toHaveAttribute(
      'href',
      '/collections/jewelry',
    );
    expect(within(main).getByRole('link', {name: t('common.collections')})).toBeInTheDocument();
    // No Shopify footer menu: the translated policy links are shown instead.
    const footer = await screen.findByRole('contentinfo');
    expect(within(footer).getByRole('link', {name: t('policy.privacy')})).toHaveAttribute(
      'href',
      '/policies/privacy-policy',
    );
    expect(within(footer).getByRole('link', {name: t('policy.terms')})).toHaveAttribute(
      'href',
      '/policies/terms-of-service',
    );
    expect(within(footer).queryByRole('link', {name: 'Instagram'})).not.toBeInTheDocument();
  });

  it('opens the search panel from the footer search item instead of a new window', async () => {
    const user = userEvent.setup();
    const windowOpen = vi.spyOn(window, 'open').mockImplementation(() => null);
    renderLayout();

    const footer = await screen.findByRole('contentinfo');
    await user.click(within(footer).getByRole('button', {name: t('nav.search')}));

    expect(await screen.findByRole('dialog', {name: t('search.title')})).toHaveAttribute('aria-hidden', 'false');
    expect(windowOpen).not.toHaveBeenCalled();
    windowOpen.mockRestore();
  });

  it('shows counts for favorites, fitting room and cart', async () => {
    mocks.favorites = ['a', 'b'];
    mocks.fittingRoom = ['c'];
    renderLayout();

    expect(await screen.findByRole('link', {name: `${t('nav.favorites')} (2)`})).toHaveAttribute('href', '/favorites');
    expect(screen.getByRole('link', {name: `${t('nav.fittingRoom')} (1)`})).toHaveAttribute('href', '/fitting-room');
    expect(await screen.findByRole('link', {name: t('nav.openCart', {count: 2})})).toBeInTheDocument();
  });

  it('opens the cart drawer from the bag icon and publishes a cart view', async () => {
    const user = userEvent.setup();
    renderLayout({cart: Promise.resolve(cartWith(1))});

    // Wait for the resolved cart: the loading badge (count 0) is replaced.
    await user.click(await screen.findByRole('link', {name: t('nav.openCart', {count: 1})}));

    const drawer = await screen.findByRole('dialog', {name: t('nav.shoppingBag')});
    expect(drawer).toHaveAttribute('aria-modal', 'true');
    expect(document.documentElement.style.overflow).toBe('hidden');
    expect(await within(drawer).findByText(t('cart.empty'))).toBeInTheDocument();
    expect(mocks.publish).toHaveBeenCalledWith('cart_viewed', expect.objectContaining({url: expect.any(String)}));

    await user.keyboard('{Escape}');
    expect(dialog(t('nav.shoppingBag'))).toHaveAttribute('aria-hidden', 'true');
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('opens the mobile menu, closes it with the close buttons and opens the cart from it', async () => {
    const user = userEvent.setup();
    renderLayout();

    await user.click(await screen.findByRole('button', {name: t('nav.openMenu')}));
    const menu = await screen.findByRole('dialog', {name: t('nav.menu')});
    const mobileNav = within(menu).getByRole('navigation', {name: t('nav.mobile')});
    expect(within(mobileNav).getByRole('link', {name: /Rings/})).toHaveAttribute('href', '/collections/rings');
    expect(within(menu).getByRole('link', {name: t('nav.myAccount')})).toHaveAttribute('href', '/account');

    await user.click(within(menu).getByRole('button', {name: t('nav.close')}));
    expect(dialog(t('nav.menu'))).toHaveAttribute('aria-hidden', 'true');

    await user.click(screen.getByRole('button', {name: t('nav.openMenu')}));
    await user.click(within(dialog(t('nav.menu'))).getByRole('button', {name: t('nav.shoppingBag')}));
    expect(dialog(t('nav.shoppingBag'))).toHaveAttribute('aria-hidden', 'false');

    await user.click(within(dialog(t('nav.shoppingBag'))).getByRole('button', {name: t('nav.closePanel')}));
    expect(dialog(t('nav.shoppingBag'))).toHaveAttribute('aria-hidden', 'true');
  });

  it('runs a predictive search and shows results, empty results and the explore links', async () => {
    const user = userEvent.setup();
    const {searches} = renderLayout();

    await user.click(await screen.findByRole('button', {name: t('nav.search')}));
    const panel = screen.getByRole('dialog', {name: t('search.title')});
    expect(within(panel).getByText(t('search.explore'))).toBeInTheDocument();
    expect(within(panel).getByRole('link', {name: t('common.allPieces')})).toHaveAttribute('href', '/collections/all');

    const input = within(panel).getByPlaceholderText(t('search.placeholder'));
    await user.type(input, 'ring');

    expect(await within(panel).findByRole('link', {name: /Halo ring/})).toHaveAttribute(
      'href',
      expect.stringContaining('/products/halo-ring'),
    );
    expect(within(panel).getByRole('link', {name: t('search.seeAll')})).toHaveAttribute('href', '/search?q=ring');
    expect(searches).toContain('ring');

    await user.clear(input);
    await user.type(input, 'zz');
    expect(await within(panel).findByText(t('search.noResults'))).toBeInTheDocument();
    expect(within(panel).getByText(t('search.tryAnotherTerm', {term: 'zz'}))).toBeInTheDocument();
  });

  it('goes to the full search page with the typed term and closes the panel', async () => {
    const user = userEvent.setup();
    renderLayout();

    await user.click(await screen.findByRole('button', {name: t('nav.search')}));
    const panel = screen.getByRole('dialog', {name: t('search.title')});
    await user.type(within(panel).getByPlaceholderText(t('search.placeholder')), ' gold ');
    await user.click(within(panel).getByRole('button', {name: t('search.seeAll')}));

    expect(await screen.findByText('Search page')).toBeInTheDocument();
  });

  it('submitting the search form with Enter also navigates to the search page', async () => {
    const user = userEvent.setup();
    renderLayout();

    await user.click(await screen.findByRole('button', {name: t('nav.search')}));
    const panel = screen.getByRole('dialog', {name: t('search.title')});
    await user.type(within(panel).getByPlaceholderText(t('search.placeholder')), 'pearl{Enter}');

    expect(await screen.findByText('Search page')).toBeInTheDocument();
  });

  it('clears the search input when the panel closes', async () => {
    const user = userEvent.setup();
    const {searches} = renderLayout();

    await user.click(await screen.findByRole('button', {name: t('nav.search')}));
    const panel = screen.getByRole('dialog', {name: t('search.title')});
    const input = within(panel).getByPlaceholderText(t('search.placeholder')) as HTMLInputElement;
    await user.type(input, 'ring');
    await within(panel).findByRole('link', {name: /Halo ring/});

    await act(async () => {
      await user.keyboard('{Escape}');
    });

    expect(input.value).toBe('');
    await waitFor(() => expect(searches.at(-1)).toBe(''));
  });
});
