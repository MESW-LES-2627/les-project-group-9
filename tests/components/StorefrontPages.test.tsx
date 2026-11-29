import type {ReactNode} from 'react';
import {render, screen, within} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({
  loaderData: {} as unknown,
  outletContext: undefined as unknown,
  activePath: '',
}));

type LinkProps = {
  children?: ReactNode;
  to: string;
  prefetch?: string;
  end?: boolean;
  className?: string | ((state: {isActive: boolean; isPending: boolean}) => string);
};

vi.mock('react-router', () => {
  const Link = ({children, to, prefetch: _prefetch, end: _end, className, ...props}: LinkProps) => (
    <a
      href={to}
      className={
        typeof className === 'function'
          ? className({isActive: to === mocks.activePath, isPending: false})
          : className
      }
      {...props}
    >
      {children}
    </a>
  );
  return {
    Link,
    NavLink: Link,
    Form: ({children, action}: {children?: ReactNode; action?: string}) => (
      <form action={action}>{children}</form>
    ),
    Outlet: ({context}: {context?: unknown}) => {
      mocks.outletContext = context;
      return <div data-testid="outlet" />;
    },
    useLoaderData: () => mocks.loaderData,
  };
});

vi.mock('@shopify/hydrogen', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shopify/hydrogen')>();
  return {
    ...actual,
    Image: ({alt, loading}: {alt?: string; loading?: string}) => (
      <img alt={alt ?? ''} data-loading={loading} />
    ),
    Pagination: <T,>({
      connection,
      children,
    }: {
      connection: {nodes: T[]};
      children: (props: {
        nodes: T[];
        isLoading: boolean;
        PreviousLink: (props: {children?: ReactNode}) => ReactNode;
        NextLink: (props: {children?: ReactNode}) => ReactNode;
      }) => ReactNode;
    }) => (
      <>
        {children({
          nodes: connection.nodes,
          isLoading: false,
          PreviousLink: ({children: label}) => <a href="?direction=previous">{label}</a>,
          NextLink: ({children: label}) => <a href="?direction=next">{label}</a>,
        })}
      </>
    ),
  };
});

vi.mock('~/components/product/ProductItem', () => ({
  ProductItem: ({product, loading}: {product: {title: string}; loading?: string}) => (
    <p data-testid="product" data-loading={loading}>
      {product.title}
    </p>
  ),
}));

import Page from '~/routes/pages.$handle';
import Policy from '~/routes/policies.$handle';
import Policies from '~/routes/policies._index';
import AccountLayout from '~/routes/account';
import Collections, {loader as collectionsLoader} from '~/routes/collections._index';
import AllProducts, {loader as allLoader, meta as allMeta} from '~/routes/collections.all';
import {createTranslator} from '~/lib/i18n';

const t = createTranslator('en');

function connection(nodes: unknown[]) {
  return {
    nodes,
    pageInfo: {hasPreviousPage: false, hasNextPage: false, startCursor: null, endCursor: null},
  };
}

beforeEach(() => {
  mocks.loaderData = {};
  mocks.outletContext = undefined;
  mocks.activePath = '';
});

describe('page and policy routes', () => {
  it('renders a page title and its body', () => {
    mocks.loaderData = {page: {title: 'About us', body: '<p>Hello</p>'}};
    render(<Page />);

    expect(screen.getByRole('heading', {level: 1, name: 'About us'})).toBeInTheDocument();
    expect(screen.getByText('Hello')).toBeInTheDocument();
  });

  it('renders a policy with a link back to all policies', () => {
    mocks.loaderData = {policy: {title: 'Refunds', body: '<p>30 days</p>'}};
    render(<Policy />);

    expect(screen.getByRole('heading', {level: 1, name: 'Refunds'})).toBeInTheDocument();
    expect(screen.getByRole('link', {name: t('policies.all')})).toHaveAttribute('href', '/policies');
    expect(screen.getByText('30 days')).toBeInTheDocument();
  });

  it('lists every policy', () => {
    mocks.loaderData = {
      policies: [
        {id: '1', title: 'Privacy', handle: 'privacy-policy'},
        {id: '2', title: 'Refunds', handle: 'refund-policy'},
      ],
    };
    render(<Policies />);

    expect(screen.getByRole('heading', {name: t('policies.title')})).toBeInTheDocument();
    const list = screen.getByRole('list');
    expect(within(list).getAllByRole('link')).toHaveLength(2);
    expect(within(list).getByRole('link', {name: /Refunds/})).toHaveAttribute('href', '/policies/refund-policy');
  });
});

describe('account layout', () => {
  it('greets the customer by name and passes the customer to the child routes', () => {
    const customer = {firstName: 'Ana'};
    mocks.loaderData = {customer};
    mocks.activePath = '/account/orders';
    render(<AccountLayout />);

    expect(screen.getByRole('heading', {name: t('account.welcomeName', {name: 'Ana'})})).toBeInTheDocument();
    const nav = screen.getByRole('navigation', {name: t('nav.account')});
    expect(within(nav).getByRole('link', {name: t('account.orders')})).toHaveClass('border-primary');
    expect(within(nav).getByRole('link', {name: t('account.profile')})).toHaveClass('border-transparent');
    expect(within(nav).getByRole('link', {name: t('account.addresses')})).toHaveAttribute('href', '/account/addresses');
    expect(within(nav).getByRole('button', {name: t('account.signOut')}).closest('form')).toHaveAttribute(
      'action',
      '/account/logout',
    );
    expect(mocks.outletContext).toEqual({customer});
  });

  it('uses a generic greeting without a first name, and the details title without a customer', () => {
    mocks.loaderData = {customer: {firstName: null}};
    const {unmount} = render(<AccountLayout />);
    expect(screen.getByRole('heading', {name: t('account.welcome')})).toBeInTheDocument();
    unmount();

    mocks.loaderData = {customer: null};
    render(<AccountLayout />);
    expect(screen.getByRole('heading', {name: t('account.details')})).toBeInTheDocument();
  });
});

describe('collections index', () => {
  it('queries four collections per page', async () => {
    const collections = connection([]);
    const query = vi.fn().mockResolvedValue({collections});
    const result = await collectionsLoader({
      request: new Request('http://localhost/collections'),
      context: {storefront: {query}},
    } as never);

    expect(result).toEqual({collections});
    expect(query.mock.calls[0][1].variables).toMatchObject({first: 4});
  });

  it('shows collection images, or the title when there is none', () => {
    mocks.loaderData = {
      collections: connection([
        {id: '1', title: 'Rings', handle: 'rings', image: {altText: null, url: 'x'}},
        {id: '2', title: 'Pearls', handle: 'pearls', image: null},
      ]),
    };
    render(<Collections />);

    expect(screen.getByRole('heading', {level: 1, name: t('common.collections')})).toBeInTheDocument();
    expect(screen.getByRole('img', {name: 'Rings'})).toHaveAttribute('data-loading', 'eager');
    expect(screen.getAllByText('Pearls')).toHaveLength(2);
    expect(screen.getByRole('link', {name: /Pearls/})).toHaveAttribute('href', '/collections/pearls');
    expect(screen.getByRole('link', {name: t('common.loadMore')})).toBeInTheDocument();
  });
});

describe('all products', () => {
  it('queries eight products per page and has a translated title', async () => {
    const products = connection([]);
    const query = vi.fn().mockResolvedValue({products});
    const result = await allLoader({
      request: new Request('http://localhost/collections/all'),
      context: {storefront: {query}},
    } as never);

    expect(result).toEqual({products});
    expect(query.mock.calls[0][1].variables).toMatchObject({first: 8});
    expect(allMeta({matches: []} as never)).toEqual([{title: `${t('common.allPieces')} | Jeweliette`}]);
  });

  it('lists the products with the first eight loaded eagerly', () => {
    mocks.loaderData = {
      products: connection(Array.from({length: 9}, (_, index) => ({id: String(index), title: `Piece ${index}`}))),
    };
    render(<AllProducts />);

    expect(screen.getByRole('heading', {level: 1, name: t('common.allPieces')})).toBeInTheDocument();
    const items = screen.getAllByTestId('product');
    expect(items).toHaveLength(9);
    expect(items[7]).toHaveAttribute('data-loading', 'eager');
    expect(items[8]).toHaveAttribute('data-loading', 'lazy');
  });
});
