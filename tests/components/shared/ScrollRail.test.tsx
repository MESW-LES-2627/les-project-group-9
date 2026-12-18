import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {ScrollRail} from '~/components/shared/ScrollRail';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setRailMetrics(
  rail: HTMLElement,
  metrics: {clientWidth: number; scrollWidth: number; scrollLeft: number},
) {
  Object.defineProperty(rail, 'clientWidth', {
    configurable: true,
    value: metrics.clientWidth,
  });
  Object.defineProperty(rail, 'scrollWidth', {
    configurable: true,
    value: metrics.scrollWidth,
  });
  Object.defineProperty(rail, 'scrollLeft', {
    configurable: true,
    writable: true,
    value: metrics.scrollLeft,
  });
}

describe('ScrollRail', () => {
  it('renders a labelled native horizontal rail with its children', () => {
    render(
      <ScrollRail label="Explore the collections">
        <a href="/collections/rings">Rings</a>
        <a href="/collections/pearls">Pearls</a>
      </ScrollRail>,
    );

    const rail = screen.getByRole('group', {name: 'Explore the collections'});
    expect(rail).toHaveClass('overflow-x-auto', 'snap-x');
    expect(screen.getByRole('link', {name: 'Rings'})).toHaveAttribute(
      'href',
      '/collections/rings',
    );
  });

  it('enables controls by scroll position and scrolls by about a page', async () => {
    const user = userEvent.setup();
    render(
      <ScrollRail label="Explore the collections">
        <a href="/collections/rings">Rings</a>
      </ScrollRail>,
    );
    const rail = screen.getByRole('group', {name: 'Explore the collections'});
    const scrollBy = vi.fn();
    Object.defineProperty(rail, 'scrollBy', {
      configurable: true,
      value: scrollBy,
    });
    setRailMetrics(rail, {clientWidth: 400, scrollWidth: 1000, scrollLeft: 0});
    fireEvent.scroll(rail);

    const previous = screen.getByRole('button', {name: 'Scroll back'});
    const next = screen.getByRole('button', {name: 'Scroll forward'});
    expect(previous).toBeDisabled();
    expect(next).toBeEnabled();

    await user.click(next);
    expect(scrollBy).toHaveBeenLastCalledWith({
      left: 320,
      behavior: 'smooth',
    });

    setRailMetrics(rail, {clientWidth: 400, scrollWidth: 1000, scrollLeft: 600});
    fireEvent.scroll(rail);
    expect(previous).toBeEnabled();
    expect(next).toBeDisabled();

    await user.click(previous);
    expect(scrollBy).toHaveBeenLastCalledWith({
      left: -320,
      behavior: 'smooth',
    });
  });

  it('scrolls sideways with the mouse wheel until the rail reaches its end', () => {
    render(
      <ScrollRail label="Explore the collections">
        <a href="/collections/rings">Rings</a>
      </ScrollRail>,
    );
    const rail = screen.getByRole('group', {name: 'Explore the collections'});
    setRailMetrics(rail, {clientWidth: 400, scrollWidth: 1000, scrollLeft: 0});

    const forward = new WheelEvent('wheel', {
      deltaY: 120,
      bubbles: true,
      cancelable: true,
    });
    rail.dispatchEvent(forward);
    expect(forward.defaultPrevented).toBe(true);
    expect(rail.scrollLeft).toBe(120);

    rail.scrollLeft = 600;
    const atEnd = new WheelEvent('wheel', {
      deltaY: 120,
      bubbles: true,
      cancelable: true,
    });
    rail.dispatchEvent(atEnd);
    expect(atEnd.defaultPrevented).toBe(false);
    expect(rail.scrollLeft).toBe(600);

    const horizontal = new WheelEvent('wheel', {
      deltaX: 100,
      deltaY: 30,
      bubbles: true,
      cancelable: true,
    });
    rail.dispatchEvent(horizontal);
    expect(horizontal.defaultPrevented).toBe(false);
  });

  it('leaves the wheel to the page for zoom, at the start and when nothing overflows', () => {
    render(
      <ScrollRail label="Explore the collections">
        <a href="/collections/rings">Rings</a>
      </ScrollRail>,
    );
    const rail = screen.getByRole('group', {name: 'Explore the collections'});
    const wheel = (init: WheelEventInit) => {
      const event = new WheelEvent('wheel', {bubbles: true, cancelable: true, ...init});
      rail.dispatchEvent(event);
      return event;
    };

    setRailMetrics(rail, {clientWidth: 400, scrollWidth: 1000, scrollLeft: 200});
    // Ctrl + wheel is page zoom.
    expect(wheel({deltaY: 120, ctrlKey: true}).defaultPrevented).toBe(false);
    expect(wheel({deltaY: 0, deltaX: 0}).defaultPrevented).toBe(false);
    expect(rail.scrollLeft).toBe(200);

    rail.scrollLeft = 0;
    expect(wheel({deltaY: -120}).defaultPrevented).toBe(false);

    setRailMetrics(rail, {clientWidth: 400, scrollWidth: 400, scrollLeft: 0});
    expect(wheel({deltaY: 120}).defaultPrevented).toBe(false);
    expect(rail.scrollLeft).toBe(0);
  });

  it('drags sideways with a pressed mouse and ignores touch dragging', () => {
    const onChildClick = vi.fn();
    render(
      <ScrollRail label="Explore the collections">
        <a href="/collections/rings" onClick={onChildClick}>
          Rings
        </a>
      </ScrollRail>,
    );
    const rail = screen.getByRole('group', {name: 'Explore the collections'});
    setRailMetrics(rail, {clientWidth: 400, scrollWidth: 1000, scrollLeft: 200});

    fireEvent.pointerDown(rail, {
      pointerType: 'touch',
      button: 0,
      pointerId: 1,
      clientX: 300,
    });
    fireEvent.pointerMove(rail, {
      pointerType: 'touch',
      pointerId: 1,
      clientX: 100,
    });
    expect(rail.scrollLeft).toBe(200);

    fireEvent.pointerDown(rail, {
      pointerType: 'mouse',
      button: 0,
      pointerId: 2,
      clientX: 300,
    });
    fireEvent.pointerMove(rail, {
      pointerType: 'mouse',
      pointerId: 2,
      clientX: 297,
    });
    expect(rail.scrollLeft).toBe(200);
    fireEvent.pointerMove(rail, {
      pointerType: 'mouse',
      pointerId: 2,
      clientX: 200,
    });
    expect(rail.scrollLeft).toBe(300);
    expect(rail.dataset.dragging).toBe('true');
    fireEvent.pointerUp(rail, {pointerType: 'mouse', pointerId: 2});
    expect(rail.dataset.dragging).toBeUndefined();

    // The mouse click that ends the drag (detail 1, as from a real press).
    fireEvent.click(screen.getByRole('link', {name: 'Rings'}), {detail: 1});
    expect(onChildClick).not.toHaveBeenCalled();
  });

  describe('clicks on its items', () => {
    function renderWithLink() {
      const onClick = vi.fn();
      render(
        <ScrollRail label="Explore the collections">
          <a href="/collections/rings" onClick={onClick}>
            Rings
          </a>
        </ScrollRail>,
      );
      const rail = screen.getByRole('group', {name: 'Explore the collections'});
      setRailMetrics(rail, {clientWidth: 400, scrollWidth: 1000, scrollLeft: 200});
      const link = screen.getByRole('link', {name: 'Rings'});
      const drag = () => {
        fireEvent.pointerDown(rail, {pointerType: 'mouse', button: 0, pointerId: 1, clientX: 300});
        fireEvent.pointerMove(rail, {pointerType: 'mouse', pointerId: 1, clientX: 200});
      };
      return {rail, link, onClick, drag};
    }

    it('lets a plain click through', () => {
      const {link, onClick} = renderWithLink();
      fireEvent.click(link, {detail: 1});
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('never blocks a keyboard click, even after a drag that ended without a click', () => {
      const {rail, link, onClick, drag} = renderWithLink();
      drag();
      // Released outside the window: the browser fires no click.
      fireEvent.pointerUp(rail, {pointerType: 'mouse', pointerId: 1});

      // Enter on the focused link: a click with no press (detail 0).
      fireEvent.click(link, {detail: 0});
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('lets a touch tap through after a cancelled mouse drag', () => {
      const {rail, link, onClick, drag} = renderWithLink();
      drag();
      fireEvent.pointerCancel(rail, {pointerType: 'mouse', pointerId: 1});
      expect(rail.dataset.dragging).toBeUndefined();

      fireEvent.pointerDown(rail, {pointerType: 'touch', button: 0, pointerId: 2, clientX: 250});
      fireEvent.click(link, {detail: 1});
      expect(onClick).toHaveBeenCalledTimes(1);
    });
  });

  it('auto-scrolls while the mouse rests near either edge and stops on leave', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((callback: FrameRequestCallback) => {
        frames.push(callback);
        return frames.length;
      }),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    render(
      <ScrollRail label="Explore the collections">
        <a href="/collections/rings">Rings</a>
      </ScrollRail>,
    );
    const rail = screen.getByRole('group', {name: 'Explore the collections'});
    setRailMetrics(rail, {clientWidth: 400, scrollWidth: 1000, scrollLeft: 100});
    rail.getBoundingClientRect = () =>
      ({left: 0, top: 0, width: 400, height: 300}) as DOMRect;

    const runFrame = () => {
      const callback = frames.shift();
      if (!callback) throw new Error('No animation frame queued');
      callback(16);
    };

    fireEvent.pointerMove(rail, {
      pointerType: 'mouse',
      pointerId: 1,
      clientX: 390,
    });
    expect(rail.scrollLeft).toBe(100);
    runFrame();
    expect(rail.scrollLeft).toBe(106);
    runFrame();
    expect(rail.scrollLeft).toBe(112);

    frames.length = 0;
    fireEvent.pointerLeave(rail);
    expect(cancelAnimationFrame).toHaveBeenCalled();
    expect(frames).toHaveLength(0);

    rail.scrollLeft = 200;
    fireEvent.pointerMove(rail, {
      pointerType: 'mouse',
      pointerId: 1,
      clientX: 10,
    });
    runFrame();
    expect(rail.scrollLeft).toBe(194);

    fireEvent.pointerMove(rail, {
      pointerType: 'mouse',
      pointerId: 1,
      clientX: 200,
    });
    expect(cancelAnimationFrame).toHaveBeenCalledTimes(2);
    fireEvent.pointerLeave(rail);
  });

  it('stops auto-scrolling by itself at the end of the rail', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((callback: FrameRequestCallback) => frames.push(callback)),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    render(
      <ScrollRail label="Explore the collections">
        <a href="/collections/rings">Rings</a>
      </ScrollRail>,
    );
    const rail = screen.getByRole('group', {name: 'Explore the collections'});
    setRailMetrics(rail, {clientWidth: 400, scrollWidth: 1000, scrollLeft: 590});
    rail.getBoundingClientRect = () => ({left: 0, top: 0, width: 400, height: 300}) as DOMRect;

    fireEvent.pointerMove(rail, {pointerType: 'mouse', pointerId: 1, clientX: 390});
    expect(rail.dataset.autoScrolling).toBe('true');
    // Each frame steps 6px and queues the next, until the end is reached.
    while (frames.length) frames.shift()?.(16);

    expect(rail.scrollLeft).toBe(600);
    expect(rail.dataset.autoScrolling).toBeUndefined();
    expect(screen.getByRole('button', {name: 'Scroll forward'})).toBeDisabled();
  });

  it('follows only the pointer that started the drag', () => {
    render(
      <ScrollRail label="Explore the collections">
        <a href="/collections/rings">Rings</a>
      </ScrollRail>,
    );
    const rail = screen.getByRole('group', {name: 'Explore the collections'});
    setRailMetrics(rail, {clientWidth: 400, scrollWidth: 1000, scrollLeft: 200});

    fireEvent.pointerDown(rail, {pointerType: 'mouse', button: 0, pointerId: 1, clientX: 300});
    fireEvent.pointerMove(rail, {pointerType: 'mouse', pointerId: 1, clientX: 250});
    expect(rail.scrollLeft).toBe(250);

    fireEvent.pointerMove(rail, {pointerType: 'mouse', pointerId: 2, clientX: 0});
    fireEvent.pointerUp(rail, {pointerType: 'mouse', pointerId: 2});
    expect(rail.scrollLeft).toBe(250);
    expect(rail.dataset.dragging).toBe('true');

    fireEvent.pointerUp(rail, {pointerType: 'mouse', pointerId: 1});
    expect(rail.dataset.dragging).toBeUndefined();
  });

  it('does not auto-scroll near the edges with reduced motion', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    const requestFrame = vi.fn();
    vi.stubGlobal('requestAnimationFrame', requestFrame);
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    render(
      <ScrollRail label="Explore the collections">
        <a href="/collections/rings">Rings</a>
      </ScrollRail>,
    );
    const rail = screen.getByRole('group', {name: 'Explore the collections'});
    setRailMetrics(rail, {clientWidth: 400, scrollWidth: 1000, scrollLeft: 100});
    rail.getBoundingClientRect = () =>
      ({left: 0, top: 0, width: 400, height: 300}) as DOMRect;

    fireEvent.pointerMove(rail, {
      pointerType: 'mouse',
      pointerId: 1,
      clientX: 390,
    });
    expect(requestFrame).not.toHaveBeenCalled();
    expect(rail.scrollLeft).toBe(100);
  });

  it('scrolls instantly when reduced motion is requested', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    render(
      <ScrollRail label="Explore the collections">
        <a href="/collections/rings">Rings</a>
      </ScrollRail>,
    );
    const rail = screen.getByRole('group', {name: 'Explore the collections'});
    const scrollBy = vi.fn();
    Object.defineProperty(rail, 'scrollBy', {
      configurable: true,
      value: scrollBy,
    });
    setRailMetrics(rail, {clientWidth: 300, scrollWidth: 900, scrollLeft: 0});
    fireEvent.scroll(rail);

    await user.click(screen.getByRole('button', {name: 'Scroll forward'}));
    expect(scrollBy).toHaveBeenCalledWith({left: 240, behavior: 'auto'});
  });
});
