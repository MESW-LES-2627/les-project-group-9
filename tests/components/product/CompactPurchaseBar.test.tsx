import {act, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {useRef, useState} from 'react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {CompactPurchaseBar} from '~/components/product/CompactPurchaseBar';
import {LocaleContext, toAppLocale, type LocaleCode} from '~/lib/i18n';

type Callback = (entries: Array<Partial<IntersectionObserverEntry>>) => void;
let notify: Callback = () => {};

beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: Callback) {
        notify = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.style.paddingBottom = '';
});

const price = {amount: '60.0', currencyCode: 'EUR'} as const;

/** Stands in for ProductForm: the real Add to bag button the bar forwards to. */
function Page({
  onAdd = vi.fn(),
  label = 'Add to bag',
  disabled = false,
  selectors,
}: {
  onAdd?: () => void;
  label?: string;
  disabled?: boolean;
  selectors?: React.ReactNode;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={ref} type="submit" disabled={disabled} onClick={onAdd}>
        {label}
      </button>
      <CompactPurchaseBar
        addButtonRef={ref}
        title="Teardrop Pavé Necklace"
        variantTitle="Silver"
        price={price}
        available={!disabled}
        selectors={selectors}
      />
    </>
  );
}

function scrolledPast() {
  act(() =>
    notify([
      {
        isIntersecting: false,
        boundingClientRect: {top: -200} as DOMRectReadOnly,
      },
    ]),
  );
}

function bar() {
  return document.querySelector('[data-compact-bar]') as HTMLElement;
}

describe('CompactPurchaseBar', () => {
  it('is hidden and inert while the Add to bag button is in view', () => {
    render(<Page />);
    expect(bar()).toHaveAttribute('data-compact-bar', 'hidden');
    expect(bar()).toHaveAttribute('inert');
    expect(bar()).toHaveAttribute('aria-hidden', 'true');
  });

  it('appears once the Add to bag button has scrolled out above, and hides again', () => {
    render(<Page />);
    scrolledPast();
    expect(
      screen.getByRole('region', {name: 'Quick purchase'}),
    ).toHaveAttribute('data-compact-bar', 'shown');
    expect(bar()).not.toHaveAttribute('inert');

    act(() =>
      notify([
        {
          isIntersecting: true,
          boundingClientRect: {top: 300} as DOMRectReadOnly,
        },
      ]),
    );
    expect(bar()).toHaveAttribute('data-compact-bar', 'hidden');
  });

  it('stays hidden while the button is still below the viewport', () => {
    render(<Page />);
    act(() =>
      notify([
        {
          isIntersecting: false,
          boundingClientRect: {top: 5000} as DOMRectReadOnly,
        },
      ]),
    );
    expect(bar()).toHaveAttribute('data-compact-bar', 'hidden');
  });

  it('forwards its click to the real Add to bag button', async () => {
    const onAdd = vi.fn();
    render(<Page onAdd={onAdd} />);
    scrolledPast();

    const region = screen.getByRole('region', {name: 'Quick purchase'});
    await userEvent.click(region.querySelector('button') as HTMLButtonElement);
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it('works before any animation has finished (no transition gating)', async () => {
    const onAdd = vi.fn();
    render(<Page onAdd={onAdd} />);
    scrolledPast();
    // No transitionend has fired; the button is usable right away.
    await userEvent.click(bar().querySelector('button') as HTMLButtonElement);
    expect(onAdd).toHaveBeenCalled();
  });

  it('mirrors Sold out: same label and disabled', () => {
    render(<Page label="Sold out" disabled />);
    scrolledPast();
    const button = bar().querySelector('button') as HTMLButtonElement;
    expect(button).toHaveTextContent('Sold out');
    expect(button).toBeDisabled();
    expect(bar()).toHaveTextContent('Sold out');
  });

  it('follows the real button while it is adding', async () => {
    function Adding() {
      const [adding, setAdding] = useState(false);
      return (
        <Page
          label={adding ? 'Adding…' : 'Add to bag'}
          disabled={adding}
          onAdd={() => setAdding(true)}
        />
      );
    }
    render(<Adding />);
    scrolledPast();
    const button = bar().querySelector('button') as HTMLButtonElement;
    await userEvent.click(button);
    expect(button).toHaveTextContent('Adding…');
    expect(button).toBeDisabled();
  });

  it('reserves its height while shown so it never covers content or focus', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(64);
    const {unmount} = render(<Page />);
    scrolledPast();
    expect(document.body.style.paddingBottom).toBe('64px');
    expect(document.documentElement.style.getPropertyValue('--pdp-bar-h')).toBe(
      '64px',
    );
    // jsdom simplifies the calc() expression.
    expect(document.documentElement.style.scrollPaddingBottom).toMatch(
      /calc\((64px \+ 16px|80px)\)/,
    );
    unmount();
    expect(document.body.style.paddingBottom).toBe('');
  });

  it('shows the title, selected variant and availability', () => {
    render(<Page />);
    scrolledPast();
    expect(bar()).toHaveTextContent('Teardrop Pavé Necklace');
    expect(bar()).toHaveTextContent('Silver');
    expect(bar()).toHaveTextContent('In stock');
  });

  it('keeps the selectors to desktop widths', () => {
    render(<Page selectors={<p>selectors</p>} />);
    expect(
      screen.getByText('selectors').closest('[data-compact-selectors]'),
    ).toHaveClass('hidden', 'lg:block');
  });

  it.each([
    ['en', 'Quick purchase', 'In stock'],
    ['pt', 'Compra rápida', 'Disponível'],
    ['fr', 'Achat rapide', 'En stock'],
  ] as Array<[LocaleCode, string, string]>)(
    '%s: names the bar and says it is in stock',
    (code, name, inStock) => {
      const language = {en: 'EN', pt: 'PT_PT', fr: 'FR'} as const;
      render(
        <LocaleContext.Provider
          value={toAppLocale({language: language[code], country: 'US'})}
        >
          <Page />
        </LocaleContext.Provider>,
      );
      scrolledPast();
      expect(screen.getByRole('region', {name})).toHaveTextContent(inStock);
    },
  );
});
