import {act, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {ProductMediaGate} from '~/components/product/ProductMediaGate';

afterEach(() => {
  vi.useRealTimers();
  document.body.style.overflow = '';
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
    expect(document.body.style.overflow).toBe('hidden');

    rerender(
      <ProductMediaGate ready onTimeout={onTimeout}>
        <p>Product details</p>
      </ProductMediaGate>,
    );

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(content).not.toHaveAttribute('aria-busy', 'true');
    expect(content).not.toHaveAttribute('aria-hidden');
    expect(content).not.toHaveAttribute('inert');
    expect(document.body.style.overflow).toBe('');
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
      vi.advanceTimersByTime(8000);
    });

    expect(onTimeout).toHaveBeenCalledTimes(1);
  });
});
