import {render} from '@testing-library/react';
import {afterEach, describe, expect, it} from 'vitest';
import {useSelectedOptionsInUrl} from '~/lib/variant-url';

function Page({options}: {options: Array<{name: string; value: string}>}) {
  useSelectedOptionsInUrl(options);
  return null;
}

afterEach(() => window.history.replaceState(null, '', '/'));

describe('useSelectedOptionsInUrl', () => {
  it('adds the options, keeps other parameters and keeps the router state (US-061)', () => {
    window.history.replaceState({key: 'abc', idx: 2}, '', '/products/ring?review_sort=highest&Color=Gold');
    const {rerender} = render(<Page options={[{name: 'Color', value: 'Silver'}]} />);

    expect(window.location.search).toBe('?review_sort=highest&Color=Silver');
    // React Router restores the scroll position of an entry by this key.
    expect(window.history.state).toEqual({key: 'abc', idx: 2});

    rerender(<Page options={[{name: 'Color', value: 'Gold'}]} />);
    expect(window.location.search).toBe('?review_sort=highest&Color=Gold');
  });

  it('leaves the URL alone without options', () => {
    window.history.replaceState(null, '', '/products/ring');
    render(<Page options={[]} />);
    expect(window.location.href).toMatch(/\/products\/ring$/);
  });
});
