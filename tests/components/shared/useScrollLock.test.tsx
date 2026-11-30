import {renderHook} from '@testing-library/react';
import {afterEach, describe, expect, it} from 'vitest';
import {useScrollLock} from '~/lib/use-scroll-lock';

afterEach(() => {
  document.documentElement.style.overflow = '';
});

describe('useScrollLock', () => {
  it('reference-counts overlapping locks and restores the previous value', () => {
    document.documentElement.style.overflow = 'scroll';

    const {rerender} = renderHook(
      ({first, second}: {first: boolean; second: boolean}) => {
        useScrollLock(first);
        useScrollLock(second);
      },
      {initialProps: {first: false, second: false}},
    );

    expect(document.documentElement.style.overflow).toBe('scroll');

    rerender({first: true, second: false});
    expect(document.documentElement.style.overflow).toBe('hidden');

    rerender({first: true, second: true});
    expect(document.documentElement.style.overflow).toBe('hidden');

    rerender({first: false, second: true});
    expect(document.documentElement.style.overflow).toBe('hidden');

    rerender({first: false, second: false});
    expect(document.documentElement.style.overflow).toBe('scroll');
  });
});
