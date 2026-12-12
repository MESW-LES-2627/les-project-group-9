import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({
  has: vi.fn(),
  toggle: vi.fn(),
  isLoggedIn: true,
  assign: vi.fn(),
}));

vi.mock('~/lib/fitting-room', () => ({
  useFittingRoom: () => ({
    has: mocks.has,
    toggle: mocks.toggle,
    isLoggedIn: mocks.isLoggedIn,
  }),
}));

import {FittingRoomButton} from '~/components/product/FittingRoomButton';

function renderButton() {
  return render(<FittingRoomButton variantId="variant-1" title="Ring" />);
}

beforeEach(() => {
  mocks.has.mockReset().mockReturnValue(false);
  mocks.toggle.mockReset();
  mocks.assign.mockReset();
  mocks.isLoggedIn = true;

  Object.defineProperty(window, 'location', {
    configurable: true,
    value: {
      ...window.location,
      pathname: '/products/ring',
      search: '?Color=Gold',
      assign: mocks.assign,
    },
  });
});

describe('FittingRoomButton', () => {
  it('toggles the variant when clicked', async () => {
    renderButton();

    await userEvent.click(
      screen.getByRole('button', {name: 'Add Ring to fitting room'}),
    );

    expect(mocks.toggle).toHaveBeenCalledWith('variant-1');
    expect(mocks.assign).not.toHaveBeenCalled();
  });

  it('sends a logged-out shopper to login, returning to this page', async () => {
    mocks.isLoggedIn = false;

    renderButton();

    await userEvent.click(
      screen.getByRole('button', {name: 'Log in to add Ring to fitting room'}),
    );

    expect(mocks.assign).toHaveBeenCalledWith(
      '/account/login?return_to=%2Fproducts%2Fring%3FColor%3DGold',
    );
    expect(mocks.toggle).not.toHaveBeenCalled();
  });
});

describe('FittingRoomButton as a secondary action (US-079)', () => {
  function renderAction() {
    return render(
      <FittingRoomButton variant="action" variantId="variant-1" title="Ring" />,
    );
  }

  it('shows a labelled, outlined button whose visible text is its name', async () => {
    renderAction();

    const button = screen.getByRole('button', {name: 'Add to fitting room'});
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button.className).toContain('border');
    expect(button.className).toContain('min-h-[48px]');

    await userEvent.click(button);
    expect(mocks.toggle).toHaveBeenCalledWith('variant-1');
  });

  it('says when the piece is already in the fitting room', () => {
    mocks.has.mockReturnValue(true);
    renderAction();

    expect(
      screen.getByRole('button', {name: 'In your fitting room'}),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('sends a logged-out shopper to login, returning to this page', async () => {
    mocks.isLoggedIn = false;
    renderAction();

    await userEvent.click(
      screen.getByRole('button', {name: 'Add to fitting room'}),
    );

    expect(mocks.assign).toHaveBeenCalledWith(
      '/account/login?return_to=%2Fproducts%2Fring%3FColor%3DGold',
    );
    expect(mocks.toggle).not.toHaveBeenCalled();
  });

  it('renders nothing for a variant without try-on', () => {
    render(
      <FittingRoomButton
        variant="action"
        canTryOn={false}
        variantId="variant-1"
        title="Ring"
      />,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
