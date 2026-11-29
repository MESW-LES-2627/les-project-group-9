import {render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {createRoutesStub, useLocation} from 'react-router';
import type {ReactNode} from 'react';
import {describe, expect, it, vi} from 'vitest';

// Hydrogen's <Pagination> reads its own router context, which the stub router
// does not provide; render the current page with plain links instead.
vi.mock('@shopify/hydrogen', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shopify/hydrogen')>();
  return {
    ...actual,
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

import Orders, {loader, meta} from '~/routes/account.orders._index';
import {createTranslator} from '~/lib/i18n';

type LoaderArgs = Parameters<typeof loader>[0];
type MetaArgs = Parameters<typeof meta>[0];

const t = createTranslator('en');
const ORDER_ID = 'gid://shopify/Order/101';

function order(overrides: Record<string, unknown> = {}) {
  return {
    id: ORDER_ID,
    number: 1001,
    processedAt: '2026-03-04T10:00:00Z',
    financialStatus: 'PAID',
    fulfillments: {nodes: [{status: 'SUCCESS'}]},
    totalPrice: {amount: '42.0', currencyCode: 'EUR'},
    ...overrides,
  };
}

function connection(nodes: unknown[]) {
  return {
    nodes,
    pageInfo: {hasPreviousPage: false, hasNextPage: false, startCursor: null, endCursor: null},
  };
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="search">{location.search}</output>;
}

function renderOrders(nodes: unknown[], url = '/account/orders') {
  const filters = Object.fromEntries(new URL(url, 'http://x').searchParams);
  const Stub = createRoutesStub([
    {
      path: '/account/orders',
      Component: () => (
        <>
          <Orders />
          <LocationProbe />
        </>
      ),
      loader: ({request}) => {
        const params = new URL(request.url).searchParams;
        return {
          customer: {orders: connection(nodes)},
          filters: {
            name: params.get('name') ?? filters.name,
            confirmationNumber: params.get('confirmation_number') ?? undefined,
          },
        };
      },
    },
  ]);
  render(<Stub initialEntries={[url]} />);
}

describe('orders loader', () => {
  function args(url: string, query: ReturnType<typeof vi.fn>) {
    return {
      request: new Request(url),
      context: {customerAccount: {query, i18n: {language: 'EN'}}},
    } as unknown as LoaderArgs;
  }

  it('passes the parsed filters to the orders query', async () => {
    const customer = {orders: connection([])};
    const query = vi.fn().mockResolvedValue({data: {customer}});

    const result = await loader(args('http://localhost/account/orders?name=1001', query));

    expect(result).toEqual({customer, filters: expect.objectContaining({name: '1001'})});
    expect(query.mock.calls[0][1].variables).toMatchObject({
      query: 'name:1001',
      language: 'EN',
      first: 20,
    });
  });

  it('throws when the API returns errors or no customer', async () => {
    const failing = vi.fn().mockResolvedValue({data: null, errors: [{message: 'x'}]});
    await expect(loader(args('http://localhost/account/orders', failing))).rejects.toThrow(
      'Customer orders not found',
    );
  });

  it('builds a translated page title', () => {
    expect(meta({matches: []} as unknown as MetaArgs)).toEqual([
      {title: `${t('account.orders')} | Jeweliette`},
    ]);
  });
});

describe('Orders page', () => {
  it('lists orders with their status and a link to the detail page', async () => {
    renderOrders([order()]);

    const link = await screen.findByRole('link', {name: t('orders.orderNumber', {number: 1001})});
    expect(link).toHaveAttribute('href', `/account/orders/${btoa(ORDER_ID)}`);
    expect(
      screen.getByText(`${t('order.financial.PAID')} · ${t('order.fulfillment.SUCCESS')}`),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', {name: t('orders.view')})).toBeInTheDocument();
  });

  it('omits the status line parts that are missing', async () => {
    renderOrders([order({financialStatus: null, fulfillments: {nodes: []}})]);

    await screen.findByRole('link', {name: t('orders.orderNumber', {number: 1001})});
    expect(screen.queryByText(t('order.financial.PAID'))).not.toBeInTheDocument();
  });

  it('shows the empty state with a shopping link when there are no orders', async () => {
    renderOrders([]);

    expect(await screen.findByRole('heading', {name: t('orders.emptyTitle')})).toBeInTheDocument();
    expect(screen.getByRole('link', {name: t('orders.startShopping')})).toHaveAttribute(
      'href',
      '/collections/all',
    );
    expect(screen.queryByRole('button', {name: t('common.clear')})).not.toBeInTheDocument();
  });

  it('submits trimmed filters as search params', async () => {
    const user = userEvent.setup();
    renderOrders([]);

    await user.type(await screen.findByRole('searchbox', {name: t('orders.numberLabel')}), ' 1001 ');
    await user.type(screen.getByRole('searchbox', {name: t('orders.confirmationLabel')}), 'ABC');
    await user.click(screen.getByRole('button', {name: t('nav.search')}));

    await waitFor(() =>
      expect(screen.getByTestId('search')).toHaveTextContent('?name=1001&confirmation_number=ABC'),
    );
  });

  it('shows the filtered empty state and clears the filters', async () => {
    const user = userEvent.setup();
    renderOrders([], '/account/orders?name=999');

    expect(
      await screen.findByRole('heading', {name: t('orders.emptyFilteredTitle')}),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', {name: t('filters.clear')})).toHaveAttribute(
      'href',
      '/account/orders',
    );

    await user.click(screen.getByRole('button', {name: t('common.clear')}));

    await waitFor(() => expect(screen.getByTestId('search')).toHaveTextContent(/^$/));
  });
});
