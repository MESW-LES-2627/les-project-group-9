import {act, render} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {HeroEnhancer} from '~/components/home/HeroEnhancer';

function stubMedia(fine: boolean, reduced = false) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('pointer: fine')
        ? fine
        : query.includes('prefers-reduced-motion')
          ? reduced
          : false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

function pointerEvent(
  type: string,
  init: {clientX?: number; clientY?: number; pointerType?: string},
) {
  const event = new Event(type, {bubbles: true});
  Object.assign(event, init);
  return event;
}

function heroRoot() {
  const root = document.querySelector<HTMLElement>('[data-hero]');
  if (!root) throw new Error('Hero root missing');
  root.getBoundingClientRect = () =>
    ({left: 0, top: 0, width: 200, height: 100}) as DOMRect;
  return root;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('HeroEnhancer', () => {
  it('moves the hero media with a fine pointer and resets on leave', () => {
    stubMedia(true);
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((callback: FrameRequestCallback) => {
        callback(0);
        return 0;
      }),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    render(
      <div data-hero="">
        <HeroEnhancer />
      </div>,
    );
    const root = heroRoot();

    act(() => {
      root.dispatchEvent(
        pointerEvent('pointermove', {
          clientX: 150,
          clientY: 25,
          pointerType: 'mouse',
        }),
      );
    });
    expect(root.style.getPropertyValue('--hero-shift-x')).toBe('0.500');
    expect(root.style.getPropertyValue('--hero-shift-y')).toBe('-0.500');
    expect(root.dataset.heroPointer).toBe('active');

    act(() => {
      root.dispatchEvent(
        pointerEvent('pointermove', {
          clientX: 10,
          clientY: 10,
          pointerType: 'touch',
        }),
      );
    });
    expect(root.style.getPropertyValue('--hero-shift-x')).toBe('0.500');

    act(() => {
      root.dispatchEvent(new Event('pointerleave'));
    });
    expect(root.style.getPropertyValue('--hero-shift-x')).toBe('0');
    expect(root.style.getPropertyValue('--hero-shift-y')).toBe('0');
    expect(root.dataset.heroPointer).toBe('idle');
  });

  it('does nothing for coarse pointers', () => {
    stubMedia(false);
    render(
      <div data-hero="">
        <HeroEnhancer />
      </div>,
    );
    const root = heroRoot();
    act(() => {
      root.dispatchEvent(
        pointerEvent('pointermove', {clientX: 20, clientY: 20, pointerType: 'mouse'}),
      );
    });
    expect(root.dataset.heroPointer).toBeUndefined();
  });

  it('ignores pointer moves when the hero has no size', () => {
    stubMedia(true);
    render(
      <div data-hero="">
        <HeroEnhancer />
      </div>,
    );
    const root = heroRoot();
    root.getBoundingClientRect = () =>
      ({left: 0, top: 0, width: 0, height: 0}) as DOMRect;
    act(() => {
      root.dispatchEvent(
        pointerEvent('pointermove', {clientX: 20, clientY: 20, pointerType: 'mouse'}),
      );
    });
    expect(root.dataset.heroPointer).toBeUndefined();
  });

  it('skips reduced motion and survives a listener failure without a hero', () => {
    stubMedia(true, true);
    render(
      <div data-hero="">
        <HeroEnhancer />
      </div>,
    );
    const root = heroRoot();
    act(() => {
      root.dispatchEvent(
        pointerEvent('pointermove', {clientX: 20, clientY: 20, pointerType: 'mouse'}),
      );
    });
    expect(root.dataset.heroPointer).toBeUndefined();

    stubMedia(true);
    render(<HeroEnhancer />);
    expect(root.dataset.heroPointer).toBeUndefined();

    const broken = document.createElement('div');
    broken.setAttribute('data-hero', '');
    document.body.prepend(broken);
    vi.spyOn(broken, 'addEventListener').mockImplementation(() => {
      throw new Error('listener failed');
    });
    expect(() => render(<HeroEnhancer />)).not.toThrow();
  });

  it('removes its listeners on unmount', () => {
    stubMedia(true);
    const {unmount} = render(
      <div data-hero="">
        <HeroEnhancer />
      </div>,
    );
    const root = heroRoot();
    unmount();
    act(() => {
      root.dispatchEvent(
        pointerEvent('pointermove', {clientX: 20, clientY: 20, pointerType: 'mouse'}),
      );
    });
    expect(root.dataset.heroPointer).toBeUndefined();
  });
});
