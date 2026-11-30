import {render, screen, within} from '@testing-library/react';
import {createRoutesStub} from 'react-router';
import {describe, expect, it} from 'vitest';
import * as orderRoute from '~/routes/account.orders.$id';

// US-029: the account order page shows the gem colour and engraving that were
// sent as cart line attributes and copied by Shopify onto the order line.

const MONEY = {amount: '55.0', currencyCode: 'EUR'};

function lineItem(
  id: string,
  title: string,
  customAttributes: Array<{key: string; value?: string | null}>,
) {
  return {
    id,
    title,
    quantity: 1,
    price: MONEY,
    totalDiscount: {amount: '0.0', currencyCode: 'EUR'},
    discountAllocations: [],
    image: null,
    variantTitle: 'Gold',
    customAttributes,
  };
}

function renderOrder(lineItems: ReturnType<typeof lineItem>[]) {
  const Stub = createRoutesStub([
    {
      path: '/account/orders/:id',
      Component: orderRoute.default as never,
      loader: () => ({
        order: {
          id: 'gid://shopify/Order/101',
          name: '#1001',
          processedAt: '2026-11-01T10:00:00Z',
          confirmationNumber: null,
          statusPageUrl: 'https://example.com/status',
          subtotal: MONEY,
          totalTax: MONEY,
          totalPrice: MONEY,
          shippingAddress: null,
        },
        lineItems,
        discountValue: null,
        discountPercentage: null,
        fulfillmentStatus: null,
        ratings: Promise.resolve({status: 'load_error'}),
      }),
    },
  ]);
  return render(<Stub initialEntries={['/account/orders/abc']} />);
}

async function rowFor(title: string) {
  const cell = await screen.findByText(title);
  const row = cell.closest('tr');
  if (!row) throw new Error(`No row for ${title}`);
  return row;
}

describe('account order page customization', () => {
  it('shows the gem colour and engraving of a customized piece', async () => {
    renderOrder([
      lineItem('line-1', 'Aura bracelet', [
        {key: 'Gem color', value: 'Ruby'},
        {key: 'Engraving', value: 'Ana Maria'},
      ]),
    ]);

    const row = await rowFor('Aura bracelet');

    expect(within(row).getByText('Gem color')).toBeInTheDocument();
    expect(within(row).getByText('Ruby')).toBeInTheDocument();
    expect(within(row).getByText('Engraving')).toBeInTheDocument();
    expect(within(row).getByText('Ana Maria')).toBeInTheDocument();
  });

  it('shows only the engraving when no gem colour was chosen', async () => {
    renderOrder([
      lineItem('line-1', 'Aura bracelet', [{key: 'Engraving', value: 'zq'}]),
    ]);

    const row = await rowFor('Aura bracelet');

    expect(within(row).getByText('zq')).toBeInTheDocument();
    expect(within(row).queryByText('Gem color')).not.toBeInTheDocument();
  });

  it('shows nothing extra on a line without customization', async () => {
    renderOrder([
      lineItem('line-2', 'Crystal necklace', [
        {key: '_internal', value: 'hidden'},
      ]),
    ]);

    const row = await rowFor('Crystal necklace');

    expect(within(row).queryByRole('definition')).not.toBeInTheDocument();
    expect(within(row).queryByText('hidden')).not.toBeInTheDocument();
  });
});
