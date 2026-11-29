import {render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {createRoutesStub, data} from 'react-router';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {FittingRoomPiece} from '~/lib/profile/fitting-room';

const mocks = vi.hoisted(() => ({
  room: {
    ids: [] as string[],
    ready: true,
    isLoggedIn: true,
    toggle: vi.fn(),
    setIds: vi.fn(),
  },
}));

vi.mock('~/lib/fitting-room', () => ({useFittingRoom: () => mocks.room}));

// The view has its own tests; this stub exposes the callbacks the page wires up.
vi.mock('~/components/fitting-room/FittingRoomView', () => ({
  FittingRoomView: (props: {
    pieces: FittingRoomPiece[];
    selectedIds: string[];
    movingId: string | null;
    isMobile: boolean;
    onToggle: (id: string) => void;
    onSelectAll: () => void;
    onClear: () => void;
    onMoveToCart: (id: string) => void;
    onRemove: (id: string) => void;
  }) => (
    <div>
      <output data-testid="pieces">{props.pieces.map((piece) => piece.variantId).join(',')}</output>
      <output data-testid="selected">{props.selectedIds.join(',')}</output>
      <output data-testid="moving">{props.movingId ?? ''}</output>
      <output data-testid="mobile">{String(props.isMobile)}</output>
      <button type="button" onClick={() => props.onToggle(props.pieces[0].variantId)}>
        toggle first
      </button>
      <button type="button" onClick={props.onSelectAll}>
        select all
      </button>
      <button type="button" onClick={props.onClear}>
        clear
      </button>
      <button type="button" onClick={() => props.onMoveToCart(props.pieces[0].variantId)}>
        move first
      </button>
      <button type="button" onClick={() => props.onRemove(props.pieces[0].variantId)}>
        remove first
      </button>
    </div>
  ),
}));

import FittingRoom, {meta} from '~/routes/fitting-room';
import {createTranslator} from '~/lib/i18n';

const t = createTranslator('en');
const RING = 'gid://shopify/ProductVariant/1';
const EARRING = 'gid://shopify/ProductVariant/2';
const GONE = 'gid://shopify/ProductVariant/3';

function piece(variantId: string, tryOn: unknown): FittingRoomPiece {
  return {variantId, tryOn} as unknown as FittingRoomPiece;
}

function renderPage({
  url = '/fitting-room',
  pieces = [piece(RING, {id: RING}), piece(EARRING, null)],
  move = () => ({fittingRoom: [EARRING], cart: {id: 'c'}}) as unknown,
}: {url?: string; pieces?: FittingRoomPiece[]; move?: () => unknown} = {}) {
  const loads: string[] = [];
  const Stub = createRoutesStub([
    {
      path: '/fitting-room',
      Component: FittingRoom,
      loader: ({request}) => {
        const search = new URL(request.url).search;
        if (search.includes('ids=')) loads.push(search);
        return {pieces, isMobile: true};
      },
      action: () => move(),
    },
  ]);
  window.history.replaceState(null, '', url);
  render(<Stub initialEntries={[url]} />);
  return {loads};
}

beforeEach(() => {
  mocks.room.ids = [RING, EARRING];
  mocks.room.ready = true;
  mocks.room.isLoggedIn = true;
  mocks.room.toggle.mockReset();
  mocks.room.setIds.mockReset();
});

describe('fitting room page', () => {
  it('has a translated, non-indexed title', () => {
    expect(meta({matches: []} as never)).toEqual([
      {title: `${t('nav.fittingRoom')} | Jeweliette`},
      {name: 'robots', content: 'noindex'},
    ]);
  });

  it('shows a loading state until the profile is ready', async () => {
    mocks.room.ready = false;
    renderPage();
    expect(await screen.findByText(t('fittingRoom.loading'))).toBeInTheDocument();
  });

  it('asks guests to log in and returns them to the page', async () => {
    mocks.room.isLoggedIn = false;
    renderPage({url: '/fitting-room?x=1'});

    expect(await screen.findByRole('heading', {name: t('fittingRoom.loginTitle')})).toBeInTheDocument();
    expect(screen.getByRole('link', {name: t('common.logIn')}).getAttribute('href')).toContain(
      encodeURIComponent('/fitting-room?x=1'),
    );
  });

  it('shows the empty state without loading pieces', async () => {
    mocks.room.ids = [];
    const {loads} = renderPage();

    expect(await screen.findByRole('heading', {name: t('fittingRoom.emptyTitle')})).toBeInTheDocument();
    expect(screen.getByRole('link', {name: t('home.exploreCollection')})).toHaveAttribute('href', '/collections/all');
    expect(loads).toEqual([]);
  });

  it('loads the stored pieces and hides pieces no longer in the room', async () => {
    mocks.room.ids = [RING];
    const {loads} = renderPage({pieces: [piece(RING, {id: RING}), piece(GONE, null)]});

    expect(await screen.findByTestId('pieces')).toHaveTextContent(RING);
    expect(screen.getByTestId('pieces')).not.toHaveTextContent(GONE);
    expect(screen.getByTestId('mobile')).toHaveTextContent('true');
    expect(loads).toEqual([`?ids=${encodeURIComponent(RING)}`]);
  });

  it('explains when none of the stored pieces can be loaded', async () => {
    renderPage({pieces: []});
    expect(await screen.findByRole('heading', {name: t('fittingRoom.unavailableTitle')})).toBeInTheDocument();
  });

  it('selects pieces explicitly: toggle, select all with a model, and clear', async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByTestId('pieces');
    expect(screen.getByTestId('selected')).toHaveTextContent(/^$/);

    await user.click(screen.getByRole('button', {name: 'toggle first'}));
    expect(screen.getByTestId('selected')).toHaveTextContent(RING);
    await user.click(screen.getByRole('button', {name: 'toggle first'}));
    expect(screen.getByTestId('selected')).toHaveTextContent(/^$/);

    // Only pieces with a try-on model are selected.
    await user.click(screen.getByRole('button', {name: 'select all'}));
    expect(screen.getByTestId('selected')).toHaveTextContent(new RegExp(`^${RING}$`));

    await user.click(screen.getByRole('button', {name: 'clear'}));
    expect(screen.getByTestId('selected')).toHaveTextContent(/^$/);

    await user.click(screen.getByRole('button', {name: 'remove first'}));
    expect(mocks.room.toggle).toHaveBeenCalledWith(RING);
  });

  it('preselects the pieces of a QR look link that are in the room', async () => {
    renderPage({url: `/fitting-room?tryOn=1&ids=${encodeURIComponent(`${EARRING},${GONE}`)}`});

    await waitFor(() => expect(screen.getByTestId('selected')).toHaveTextContent(new RegExp(`^${EARRING}$`)));
  });

  it('moves a piece to the cart and stores the returned fitting room', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', {name: 'move first'}));

    await waitFor(() => expect(mocks.room.setIds).toHaveBeenCalledWith([EARRING]));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the move error and keeps the room unchanged', async () => {
    const user = userEvent.setup();
    renderPage({move: () => data({error: 'Sold out'}, {status: 400})});

    await user.click(await screen.findByRole('button', {name: 'move first'}));

    expect(await screen.findByRole('alert')).toHaveTextContent('Sold out');
    expect(mocks.room.setIds).not.toHaveBeenCalled();
  });
});
