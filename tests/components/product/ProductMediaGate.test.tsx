import {act, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {
  ProductMediaGate,
  PRODUCT_MEDIA_READY_TIMEOUT_MS,
} from '~/components/product/ProductMediaGate';

afterEach(() => {
  vi.useRealTimers();
  document.documentElement.style.overflow = '';
});

describe('ProductMediaGate', () => {
  it('covers the page until the primary image is ready', () => {
    const onTimeout = vi.fn();
    const {rerender} = render(
      <ProductMediaGate ready={false} onTimeout={onTimeout}>
        <p>Product details</p>
      </ProductMediaGate>,
    );

    expect(
      screen.getByRole('status', {name: 'Loading…'}),
    ).toBeInTheDocument();
    expect(screen.getByText('Loading…')).toBeInTheDocument();

    const content = screen.getByText('Product details').parentElement;
    expect(content).toHaveAttribute('aria-busy', 'true');
    expect(content).toHaveAttribute('aria-hidden', 'true');
    expect(content).toHaveAttribute('inert');
    expect(document.documentElement.style.overflow).toBe('hidden');

    rerender(
      <ProductMediaGate ready onTimeout={onTimeout}>
        <p>Product details</p>
      </ProductMediaGate>,
    );

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(content).not.toHaveAttribute('aria-busy', 'true');
    expect(content).not.toHaveAttribute('aria-hidden');
    expect(content).not.toHaveAttribute('inert');
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('restores the previous scroll state when unmounted before ready', () => {
    document.documentElement.style.overflow = 'scroll';

    const {unmount} = render(
      <ProductMediaGate ready={false} onTimeout={vi.fn()}>
        <p>Product details</p>
      </ProductMediaGate>,
    );

    expect(document.documentElement.style.overflow).toBe('hidden');
    unmount();
    expect(document.documentElement.style.overflow).toBe('scroll');
  });

  it('does not call the timeout after the image is ready', async () => {
    vi.useFakeTimers();
    const onTimeout = vi.fn();

    const {rerender} = render(
      <ProductMediaGate ready={false} onTimeout={onTimeout}>
        <p>Product details</p>
      </ProductMediaGate>,
    );

    rerender(
      <ProductMediaGate ready onTimeout={onTimeout}>
        <p>Product details</p>
      </ProductMediaGate>,
    );

    await act(async () => {
      vi.advanceTimersByTime(PRODUCT_MEDIA_READY_TIMEOUT_MS);
    });

    expect(onTimeout).not.toHaveBeenCalled();
  });

  it('reveals the page after the image timeout', async () => {
    vi.useFakeTimers();
    const onTimeout = vi.fn();

    render(
      <ProductMediaGate ready={false} onTimeout={onTimeout}>
        <p>Product details</p>
      </ProductMediaGate>,
    );

    await act(async () => {
      vi.advanceTimersByTime(PRODUCT_MEDIA_READY_TIMEOUT_MS);
    });

    expect(onTimeout).toHaveBeenCalledTimes(1);
  });
});
