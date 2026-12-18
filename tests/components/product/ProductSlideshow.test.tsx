import {act, fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, describe, expect, it, vi} from 'vitest';
import type {CatalogProduct} from '~/lib/jeweliette-catalog';

vi.mock('react-router', () => ({
  Link: ({
    children,
    to,
    ...props
  }: React.PropsWithChildren<
    React.AnchorHTMLAttributes<HTMLAnchorElement> & {to?: string}
  >) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('@shopify/hydrogen', () => ({
  Image: ({data, alt}: {data: {url: string}; alt: string}) => (
    <img src={data.url} alt={alt} />
  ),
}));

import {ProductSlideshow} from '~/components/product/ProductSlideshow';

function product(
  id: string,
  title: string,
  productType = 'Jewelry',
): CatalogProduct {
  return {
    id: `gid://shopify/Product/${id}`,
    title,
    handle: title.toLowerCase().replaceAll(' ', '-'),
    productType,
    featuredImage: {
      id: `gid://shopify/ProductImage/${id}`,
      url: `/product-${id}.jpg`,
      altText: title,
    },
    images: {nodes: []},
    options: [],
    priceRange: {
      minVariantPrice: {amount: '10.00', currencyCode: 'EUR'},
    },
  };
}

const products = [
  product('1', 'Piece A'),
  product('2', 'Piece B'),
  product('3', 'Piece C'),
  product('4', 'Piece D'),
];

function segmentFill(button: HTMLElement): HTMLElement {
  const fill = button.querySelector('[data-progress-fill]');
  if (!(fill instanceof HTMLElement)) {
    throw new Error('Progress segment fill not found');
  }
  return fill;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ProductSlideshow', () => {
  it('shows the first best seller with its rank, category and product link', () => {
    render(<ProductSlideshow products={products} />);

    expect(
      screen.getByRole('link', {name: 'View Piece A'}),
    ).toHaveAttribute('href', '/products/piece-a');
    expect(screen.getByText('#1 Best seller · Jewelry')).toBeInTheDocument();
    expect(
      screen.getByRole('region', {name: 'Top-selling products'}),
    ).toBeInTheDocument();
  });

  it('moves with the arrows and chooses a slide with the dots', async () => {
    const user = userEvent.setup();
    render(<ProductSlideshow products={products} />);

    await user.click(screen.getByRole('button', {name: 'Next slide'}));
    expect(screen.getByRole('link', {name: 'View Piece B'})).toBeInTheDocument();

    await user.click(screen.getByRole('button', {name: 'Previous slide'}));
    expect(screen.getByRole('link', {name: 'View Piece A'})).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', {name: 'Show slide 3: Piece C'}),
    );
    expect(screen.getByRole('link', {name: 'View Piece C'})).toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: 'Show slide 3: Piece C'}),
    ).toHaveAttribute('aria-current', 'true');
  });

  it('fills the active progress segment and advances every five seconds', async () => {
    vi.useFakeTimers();
    render(<ProductSlideshow products={products} />);

    expect(screen.getByRole('link', {name: 'View Piece A'})).toBeInTheDocument();

    const first = screen.getByRole('button', {
      name: 'Show slide 1: Piece A',
    });
    expect(segmentFill(first).style.width).toBe('0%');

    await act(async () => {
      vi.advanceTimersByTime(2500);
    });
    expect(parseFloat(segmentFill(first).style.width)).toBeCloseTo(50, 3);

    await act(async () => {
      vi.advanceTimersByTime(2500);
    });
    expect(screen.getByRole('link', {name: 'View Piece B'})).toBeInTheDocument();
  });

  it('pauses autoplay while focus is inside and resumes when it leaves', async () => {
    vi.useFakeTimers();
    render(<ProductSlideshow products={products} />);

    const next = screen.getByRole('button', {name: 'Next slide'});
    await act(async () => {
      next.focus();
    });

    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('link', {name: 'View Piece A'})).toBeInTheDocument();

    await act(async () => {
      next.blur();
    });
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('link', {name: 'View Piece B'})).toBeInTheDocument();
  });

  it('preserves progress while focus pauses the autoplay', async () => {
    vi.useFakeTimers();
    render(<ProductSlideshow products={products} />);

    const fill = () =>
      segmentFill(
        screen.getByRole('button', {name: 'Show slide 1: Piece A'}),
      );

    await act(async () => {
      vi.advanceTimersByTime(2500);
    });
    expect(parseFloat(fill().style.width)).toBeCloseTo(50, 3);

    const next = screen.getByRole('button', {name: 'Next slide'});
    await act(async () => {
      next.focus();
    });

    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(parseFloat(fill().style.width)).toBeCloseTo(50, 3);

    await act(async () => {
      next.blur();
    });
    await act(async () => {
      vi.advanceTimersByTime(2500);
    });
    expect(screen.getByRole('link', {name: 'View Piece B'})).toBeInTheDocument();
  });

  it('does not autoplay when reduced motion is requested', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );

    render(<ProductSlideshow products={products} />);

    await act(async () => {
      vi.advanceTimersByTime(10000);
    });

    expect(screen.getByRole('link', {name: 'View Piece A'})).toBeInTheDocument();
  });

  it('shows progress with a single product', async () => {
    vi.useFakeTimers();
    render(<ProductSlideshow products={[products[0]]} />);

    const segment = screen.getByRole('button', {
      name: 'Show slide 1: Piece A',
    });

    expect(segmentFill(segment).style.width).toBe('0%');
    expect(
      screen.queryByRole('button', {name: 'Next slide'}),
    ).not.toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(2500);
    });
    expect(parseFloat(segmentFill(segment).style.width)).toBeCloseTo(50, 3);
  });

  it('keeps the last slide progress inside its segment', async () => {
    vi.useFakeTimers();
    render(<ProductSlideshow products={products} />);

    fireEvent.click(
      screen.getByRole('button', {name: 'Show slide 4: Piece D'}),
    );

    const last = () =>
      segmentFill(
        screen.getByRole('button', {name: 'Show slide 4: Piece D'}),
      );

    expect(last().style.width).toBe('0%');
    expect(last().parentElement).toHaveClass('overflow-hidden');

    await act(async () => {
      vi.advanceTimersByTime(2500);
    });

    const width = parseFloat(last().style.width);
    expect(width).toBeGreaterThan(0);
    expect(width).toBeLessThanOrEqual(100);
  });

  it('renders nothing without products', () => {
    const {container} = render(<ProductSlideshow products={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('falls back to the first gallery image and to the title as alt text', () => {
    const withGallery: CatalogProduct = {
      ...product('5', 'Piece E'),
      featuredImage: null,
      images: {
        nodes: [{id: 'gid://shopify/ProductImage/50', url: '/gallery-5.jpg', altText: ''}],
      },
    };

    const {container} = render(<ProductSlideshow products={[withGallery]} />);
    const image = container.querySelector('img');

    expect(image).toHaveAttribute('src', '/gallery-5.jpg');
    expect(image).toHaveAttribute('alt', 'Piece E');
  });

  it('shows no image and no category when the product has neither', () => {
    const bare: CatalogProduct = {
      ...product('6', 'Piece F', ''),
      featuredImage: null,
      images: undefined,
    };

    render(<ProductSlideshow products={[bare]} />);

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText('#1 Best seller')).toBeInTheDocument();
  });

  it('does not advance while the page is hidden', async () => {
    vi.useFakeTimers();
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);

    render(<ProductSlideshow products={products} />);

    await act(async () => {
      vi.advanceTimersByTime(10000);
    });

    expect(screen.getByRole('link', {name: 'View Piece A'})).toBeInTheDocument();
    expect(
      segmentFill(screen.getByRole('button', {name: 'Show slide 1: Piece A'}))
        .style.width,
    ).toBe('0%');
  });

  it('returns to the first slide when the active product is removed', async () => {
    const user = userEvent.setup();
    const {rerender} = render(<ProductSlideshow products={products} />);

    await user.click(
      screen.getByRole('button', {name: 'Show slide 4: Piece D'}),
    );
    expect(screen.getByRole('link', {name: 'View Piece D'})).toBeInTheDocument();

    rerender(<ProductSlideshow products={products.slice(0, 2)} />);

    expect(screen.getByRole('link', {name: 'View Piece A'})).toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: 'Show slide 1: Piece A'}),
    ).toHaveAttribute('aria-current', 'true');
  });

  it('wraps from the first slide to the last and back with the arrows', async () => {
    const user = userEvent.setup();
    render(<ProductSlideshow products={products} />);

    await user.click(screen.getByRole('button', {name: 'Previous slide'}));
    expect(screen.getByRole('link', {name: 'View Piece D'})).toBeInTheDocument();

    await user.click(screen.getByRole('button', {name: 'Next slide'}));
    expect(screen.getByRole('link', {name: 'View Piece A'})).toBeInTheDocument();
  });

  it('autoplays from the last slide back to the first', async () => {
    vi.useFakeTimers();
    render(<ProductSlideshow products={products} />);

    // fireEvent does not move focus, so autoplay keeps running.
    fireEvent.click(screen.getByRole('button', {name: 'Show slide 4: Piece D'}));
    expect(screen.getByRole('link', {name: 'View Piece D'})).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('link', {name: 'View Piece A'})).toBeInTheDocument();
  });

  it('restarts progress on a manual move and fills the earlier segments', async () => {
    vi.useFakeTimers();
    render(<ProductSlideshow products={products} />);

    const segment = (index: number, title: string) =>
      segmentFill(
        screen.getByRole('button', {name: `Show slide ${index}: ${title}`}),
      );

    await act(async () => {
      vi.advanceTimersByTime(2500);
    });
    expect(parseFloat(segment(1, 'Piece A').style.width)).toBeCloseTo(50, 3);

    fireEvent.click(screen.getByRole('button', {name: 'Next slide'}));
    expect(segment(1, 'Piece A').style.width).toBe('100%');
    expect(segment(2, 'Piece B').style.width).toBe('0%');

    fireEvent.click(screen.getByRole('button', {name: 'Show slide 3: Piece C'}));
    expect(segment(1, 'Piece A').style.width).toBe('100%');
    expect(segment(2, 'Piece B').style.width).toBe('100%');
    expect(segment(3, 'Piece C').style.width).toBe('0%');
    expect(segment(4, 'Piece D').style.width).toBe('0%');
  });

  it('announces the slide only while focus is inside', async () => {
    render(<ProductSlideshow products={products} />);

    const status = screen.getByText('Slide 1 of 4: Piece A');
    expect(status).toHaveAttribute('aria-live', 'off');
    expect(status).toHaveAttribute('aria-atomic', 'true');

    const next = screen.getByRole('button', {name: 'Next slide'});
    await act(async () => {
      next.focus();
    });
    expect(status).toHaveAttribute('aria-live', 'polite');

    fireEvent.click(next);
    expect(status).toHaveTextContent('Slide 2 of 4: Piece B');

    await act(async () => {
      next.blur();
    });
    expect(status).toHaveAttribute('aria-live', 'off');
  });

  it('stays paused when focus moves to another control inside', async () => {
    vi.useFakeTimers();
    render(<ProductSlideshow products={products} />);

    const next = screen.getByRole('button', {name: 'Next slide'});
    const previous = screen.getByRole('button', {name: 'Previous slide'});

    await act(async () => {
      next.focus();
    });
    // A blur whose next target is still inside the carousel must not resume autoplay.
    fireEvent.blur(next, {relatedTarget: previous});

    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('link', {name: 'View Piece A'})).toBeInTheDocument();

    fireEvent.blur(next, {relatedTarget: document.body});
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('link', {name: 'View Piece B'})).toBeInTheDocument();
  });

  it('pauses and resumes autoplay with the pause control', async () => {
    vi.useFakeTimers();
    render(<ProductSlideshow products={products} />);

    const pause = screen.getByRole('button', {name: 'Pause slideshow'});
    fireEvent.click(pause);

    expect(
      screen.getByRole('button', {name: 'Play slideshow'}),
    ).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(10000);
    });
    expect(screen.getByRole('link', {name: 'View Piece A'})).toBeInTheDocument();

    const play = screen.getByRole('button', {name: 'Play slideshow'});
    await act(async () => {
      play.focus();
      fireEvent.click(play);
    });

    expect(
      screen.getByRole('button', {name: 'Pause slideshow'}),
    ).toBeInTheDocument();
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('link', {name: 'View Piece B'})).toBeInTheDocument();
  });

  it('pauses autoplay while hovered and resumes when the pointer leaves', async () => {
    vi.useFakeTimers();
    render(<ProductSlideshow products={products} />);

    const region = screen.getByRole('region', {name: 'Top-selling products'});
    fireEvent.mouseEnter(region);

    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('link', {name: 'View Piece A'})).toBeInTheDocument();

    fireEvent.mouseLeave(region);
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('link', {name: 'View Piece B'})).toBeInTheDocument();
  });

  it('keeps playing after Play while hovered, until focus leaves the slideshow', async () => {
    vi.useFakeTimers();
    render(
      <>
        <ProductSlideshow products={products} />
        <button type="button">Outside</button>
      </>,
    );
    const region = screen.getByRole('region', {name: 'Top-selling products'});
    fireEvent.mouseEnter(region);
    fireEvent.click(screen.getByRole('button', {name: 'Pause slideshow'}));
    const play = screen.getByRole('button', {name: 'Play slideshow'});
    await act(async () => {
      play.focus();
      fireEvent.click(play);
    });

    // Leaving and coming back with the mouse does not pause it again.
    fireEvent.mouseLeave(region);
    fireEvent.mouseEnter(region);
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('link', {name: 'View Piece B'})).toBeInTheDocument();

    // Once focus leaves, hovering pauses it as before.
    await act(async () => {
      screen.getByRole('button', {name: 'Outside'}).focus();
    });
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('link', {name: 'View Piece B'})).toBeInTheDocument();
  });

  it('moves slides with horizontal touch swipes and ignores vertical ones', () => {
    render(<ProductSlideshow products={products} />);
    const region = screen.getByRole('region', {name: 'Top-selling products'});

    fireEvent.pointerDown(region, {
      pointerType: 'touch',
      pointerId: 1,
      clientX: 200,
      clientY: 100,
    });
    fireEvent.pointerUp(region, {
      pointerType: 'touch',
      pointerId: 1,
      clientX: 120,
      clientY: 105,
    });
    expect(screen.getByRole('link', {name: 'View Piece B'})).toBeInTheDocument();

    fireEvent.pointerDown(region, {
      pointerType: 'touch',
      pointerId: 2,
      clientX: 100,
      clientY: 100,
    });
    fireEvent.pointerUp(region, {
      pointerType: 'touch',
      pointerId: 2,
      clientX: 180,
      clientY: 110,
    });
    expect(screen.getByRole('link', {name: 'View Piece A'})).toBeInTheDocument();

    fireEvent.pointerDown(region, {
      pointerType: 'touch',
      pointerId: 3,
      clientX: 100,
      clientY: 150,
    });
    fireEvent.pointerUp(region, {
      pointerType: 'touch',
      pointerId: 3,
      clientX: 105,
      clientY: 60,
    });
    expect(screen.getByRole('link', {name: 'View Piece A'})).toBeInTheDocument();
  });

  describe('a click after a swipe', () => {
    function swipe() {
      render(<ProductSlideshow products={products} />);
      const region = screen.getByRole('region', {name: 'Top-selling products'});
      fireEvent.pointerDown(region, {pointerType: 'touch', pointerId: 1, clientX: 200, clientY: 100});
      fireEvent.pointerUp(region, {pointerType: 'touch', pointerId: 1, clientX: 100, clientY: 100});
      const reached = vi.fn();
      document.addEventListener('click', reached);
      return {link: screen.getByRole('link', {name: 'View Piece B'}), reached};
    }

    it('blocks the click that the swipe itself fires, so the slide does not open', () => {
      const {link, reached} = swipe();
      const event = new MouseEvent('click', {bubbles: true, cancelable: true, detail: 1});
      link.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(reached).not.toHaveBeenCalled();
      document.removeEventListener('click', reached);
    });

    it('never blocks a keyboard click, even when the swipe fired no click', () => {
      const {link, reached} = swipe();
      // Enter on the focused slide link: a click with no press (detail 0).
      fireEvent.click(link, {detail: 0});
      expect(reached).toHaveBeenCalledTimes(1);
      document.removeEventListener('click', reached);
    });
  });

  it('hides the pause control when reduced motion is requested', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    render(<ProductSlideshow products={products} />);

    expect(
      screen.queryByRole('button', {name: 'Pause slideshow'}),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: 'Next slide'}),
    ).toBeInTheDocument();
  });
});
