import type {ReactNode} from 'react';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({
  close: vi.fn(),
  lineItem: vi.fn(),
}));

vi.mock('react-router', () => ({
  Link: ({children, to, onClick}: {children?: ReactNode; to: string; onClick?: () => void}) => (
    <a
      href={to}
      onClick={(event) => {
        event.preventDefault();
        onClick?.();
      }}
    >
      {children}
    </a>
  ),
}));

vi.mock('@shopify/hydrogen', () => ({useOptimisticCart: <T,>(cart: T) => cart}));
vi.mock('~/components/layout/Aside', () => ({useAside: () => ({close: mocks.close})}));
vi.mock('~/components/cart/CartSummary', () => ({
  CartSummary: ({layout}: {layout: string}) => <div data-testid="summary">{layout}</div>,
}));
vi.mock('~/components/cart/CartLineItem', () => ({
  CartLineItem: (props: {line: {id: string}; childrenMap: Record<string, Array<{id: string}>>}) => {
    mocks.lineItem(props);
    return <li data-testid="line">{props.line.id}</li>;
  },
}));

import {CartMain} from '~/components/cart/CartMain';
import {createTranslator} from '~/lib/i18n';

const t = createTranslator('en');

function cart(lines: unknown[], totalQuantity = lines.length) {
  return {totalQuantity, lines: {nodes: lines}} as never;
}

beforeEach(() => {
  mocks.close.mockReset();
  mocks.lineItem.mockReset();
});

describe('CartMain', () => {
  it('shows the empty state in the drawer and closes it when continuing to shop', async () => {
    const user = userEvent.setup();
    render(<CartMain cart={null} layout="aside" />);

    expect(screen.getByRole('region', {name: t('cart.region.drawer')})).toBeInTheDocument();
    expect(screen.getByRole('heading', {name: t('cart.empty')})).toBeInTheDocument();
    await user.click(screen.getByRole('link', {name: t('cart.continueShopping')}));
    expect(mocks.close).toHaveBeenCalledOnce();
    expect(screen.queryByTestId('summary')).not.toBeInTheDocument();
  });

  it('lists top-level lines, groups child lines under their parent and shows the summary', () => {
    const parent = {id: 'parent'};
    const child = {id: 'child', parentRelationship: {parent: {id: 'parent'}}};
    const bundle = {
      id: 'bundle',
      lineComponents: [
        {id: 'part-a', parentRelationship: {parent: {id: 'bundle'}}},
        {id: 'part-b', parentRelationship: {parent: {id: 'bundle'}}},
      ],
    };
    const orphanParent = {id: 'other', parentRelationship: null};

    render(<CartMain cart={cart([parent, child, bundle, orphanParent])} layout="page" />);

    expect(screen.getByRole('region', {name: t('cart.region.page')})).toBeInTheDocument();
    expect(screen.getAllByTestId('line').map((line) => line.textContent)).toEqual(['parent', 'bundle', 'other']);
    expect(screen.getByTestId('summary')).toHaveTextContent('page');

    const {childrenMap} = mocks.lineItem.mock.calls[0][0];
    expect(childrenMap.parent.map((line: {id: string}) => line.id)).toEqual(['child']);
    expect(childrenMap.bundle.map((line: {id: string}) => line.id)).toEqual(['part-a', 'part-b']);
  });

  it('merges component lines of several bundles that share a parent', () => {
    const lines = [
      {id: 'b1', lineComponents: [{id: 'x', parentRelationship: {parent: {id: 'p'}}}]},
      {id: 'b2', lineComponents: [{id: 'y', parentRelationship: {parent: {id: 'p'}}}]},
    ];
    render(<CartMain cart={cart(lines)} layout="aside" />);

    const {childrenMap} = mocks.lineItem.mock.calls[0][0];
    expect(childrenMap.p.map((line: {id: string}) => line.id)).toEqual(['x', 'y']);
  });

  it('hides the summary while the optimistic quantity is zero', () => {
    render(<CartMain cart={cart([{id: 'a'}], 0)} layout="page" />);

    expect(screen.getAllByTestId('line')).toHaveLength(1);
    expect(screen.queryByTestId('summary')).not.toBeInTheDocument();
  });
});
