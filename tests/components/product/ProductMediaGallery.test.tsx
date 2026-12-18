import {forwardRef, type ImgHTMLAttributes} from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {ProductMediaGallery} from '~/components/product/ProductMediaGallery';
import {LocaleContext, toAppLocale, type LocaleCode} from '~/lib/i18n';
import {finishLoading} from './support/model-viewer';

vi.mock('@shopify/hydrogen', () => ({
  Image: forwardRef<
    HTMLImageElement,
    {data: {url: string}; alt?: string} & Omit<
      ImgHTMLAttributes<HTMLImageElement>,
      'src' | 'alt'
    >
  >(({data, alt, ...props}, ref) => (
    <img ref={ref} src={data.url} alt={alt} {...props} />
  )),
}));

vi.mock('@google/model-viewer', () => ({}));

const image = (n: number, width = 1000, height = 1000) => ({
  id: `image-${n}`,
  url: `https://cdn.shopify.com/image-${n}.jpg`,
  altText: `Ring view ${n}`,
  width,
  height,
});
const images = (count: number) =>
  Array.from({length: count}, (_, i) => image(i + 1));

const model = {
  url: 'https://cdn.example/signet-ring.glb',
  altText: 'Round Signet Ring 3D model',
  previewImageUrl: 'https://cdn.shopify.com/poster.jpg',
};

function frames(container: HTMLElement) {
  return [...container.querySelectorAll<HTMLElement>('[data-frame]')];
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('ProductMediaGallery layout', () => {
  it.each([
    [1, ['2']],
    [2, ['2', '2']],
    [3, ['2', '1', '1']],
    [4, ['2', '1', '1', '2']],
    [6, ['2', '1', '1', '1', '1', '2']],
  ])(
    'lays out %i images with the first full width and no empty cell',
    (count, spans) => {
      const {container} = render(
        <ProductMediaGallery images={images(count)} title="Ring" />,
      );
      expect(frames(container).map((frame) => frame.dataset.span)).toEqual(
        spans,
      );
    },
  );

  it('shows every image once, the first one eager and high priority, the others lazy', () => {
    render(<ProductMediaGallery images={images(3)} title="Ring" />);
    const [lead, second, third] = screen.getAllByRole('img', {
      name: /^Ring view/,
    });
    expect(lead).toHaveAttribute('src', image(1).url);
    expect(lead).toHaveAttribute('loading', 'eager');
    expect(lead).toHaveAttribute('fetchpriority', 'high');
    expect(second).toHaveAttribute('loading', 'lazy');
    expect(third).not.toHaveAttribute('fetchpriority');
  });

  it('uses the product title as alt text when an image has none', () => {
    render(
      <ProductMediaGallery
        images={[{...image(1), altText: null}]}
        title="Ring"
      />,
    );
    expect(screen.getByRole('img', {name: 'Ring'})).toBeInTheDocument();
  });

  it('has no rail and no position line for a single image', () => {
    render(<ProductMediaGallery images={images(1)} title="Ring" />);
    expect(
      screen.queryByRole('navigation', {name: 'Jump to an image'}),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('1 / 1')).not.toBeInTheDocument();
  });

  it('says there is no image when the product has neither images nor a model', () => {
    const onLeadReady = vi.fn();
    render(
      <ProductMediaGallery
        images={[]}
        title="Ring"
        onLeadReady={onLeadReady}
      />,
    );
    expect(screen.getByText('No image available')).toBeInTheDocument();
    expect(onLeadReady).toHaveBeenCalled();
  });
});

describe('ProductMediaGallery readiness (loading gate)', () => {
  it('signals when the lead image has loaded', async () => {
    const onLeadReady = vi.fn();
    render(
      <ProductMediaGallery
        images={images(2)}
        title="Ring"
        onLeadReady={onLeadReady}
      />,
    );
    fireEvent.load(screen.getByRole('img', {name: 'Ring view 1'}));
    await waitFor(() => expect(onLeadReady).toHaveBeenCalled());
  });

  it('signals when the lead image fails, and drops it from the gallery', async () => {
    const onLeadReady = vi.fn();
    const {container} = render(
      <ProductMediaGallery
        images={images(3)}
        title="Ring"
        onLeadReady={onLeadReady}
      />,
    );
    fireEvent.error(screen.getByRole('img', {name: 'Ring view 1'}));
    expect(onLeadReady).toHaveBeenCalled();
    expect(
      screen.queryByRole('img', {name: 'Ring view 1'}),
    ).not.toBeInTheDocument();
    expect(frames(container).map((frame) => frame.dataset.span)).toEqual([
      '2',
      '2',
    ]);
  });

  it('signals for a cached image before hydration events fire', async () => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(
      true,
    );
    const onLeadReady = vi.fn();
    render(
      <ProductMediaGallery
        images={images(2)}
        title="Ring"
        onLeadReady={onLeadReady}
      />,
    );
    await waitFor(() => expect(onLeadReady).toHaveBeenCalled());
  });

  it('removes a failed image and lays the rest out again without a gap', () => {
    const {container} = render(
      <ProductMediaGallery images={images(4)} title="Ring" />,
    );
    fireEvent.error(screen.getByRole('img', {name: 'Ring view 3'}));
    expect(
      screen.queryByRole('img', {name: 'Ring view 3'}),
    ).not.toBeInTheDocument();
    expect(frames(container).map((frame) => frame.dataset.span)).toEqual([
      '2',
      '1',
      '1',
    ]);
  });
});

describe('ProductMediaGallery rail', () => {
  it('lists every image and marks the first one as current', () => {
    render(<ProductMediaGallery images={images(3)} title="Ring" />);
    const rail = screen.getByRole('navigation', {name: 'Jump to an image'});
    const entries = within(rail).getAllByRole('button');
    expect(entries.map((entry) => entry.getAttribute('aria-label'))).toEqual([
      'Show image 1 of 3',
      'Show image 2 of 3',
      'Show image 3 of 3',
    ]);
    expect(entries[0]).toHaveAttribute('aria-current', 'true');
    expect(entries[1]).not.toHaveAttribute('aria-current');
  });

  it('uses small, lazy, low-priority square thumbnails', () => {
    render(<ProductMediaGallery images={images(2)} title="Ring" />);
    const thumb = within(
      screen.getByRole('button', {name: 'Show image 2 of 2'}),
    ).getByRole('presentation', {hidden: true});
    const url = new URL(thumb.getAttribute('src') ?? '');
    expect(url.searchParams.get('width')).toBe('88');
    expect(url.searchParams.get('crop')).toBe('center');
    expect(thumb).toHaveAttribute('loading', 'lazy');
    expect(thumb).toHaveAttribute('fetchpriority', 'low');
  });

  it('scrolls to the picked image', () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const {container} = render(
      <ProductMediaGallery images={images(3)} title="Ring" />,
    );
    fireEvent.click(screen.getByRole('button', {name: 'Show image 3 of 3'}));
    expect(scrollIntoView).toHaveBeenCalledWith(
      expect.objectContaining({block: 'start'}),
    );
    expect(scrollIntoView.mock.contexts[0]).toBe(frames(container)[2]);
  });
});

describe('ProductMediaGallery zoom', () => {
  it('opens the zoom view from the visible zoom button and returns focus on Escape', async () => {
    render(<ProductMediaGallery images={images(2)} title="Ring" />);
    const button = screen.getByRole('button', {name: 'Zoom image 2 of 2'});
    button.focus();
    fireEvent.click(button);

    const dialog = await screen.findByRole('dialog', {
      name: 'Ring, image 2 of 2',
    });
    expect(
      within(dialog).getByRole('img', {name: 'Ring view 2'}),
    ).toBeInTheDocument();

    fireEvent.keyDown(document, {key: 'Escape'});
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(button).toHaveFocus();
  });

  it('opens the zoom view when the image itself is clicked or tapped', async () => {
    render(<ProductMediaGallery images={images(2)} title="Ring" />);
    fireEvent.click(screen.getByRole('img', {name: 'Ring view 1'}));
    expect(
      await screen.findByRole('dialog', {name: 'Ring, image 1 of 2'}),
    ).toBeInTheDocument();
  });

  it('zooms with + and -, changes image with the arrows only while it fits', async () => {
    render(<ProductMediaGallery images={images(3)} title="Ring" />);
    fireEvent.click(screen.getByRole('button', {name: 'Zoom image 1 of 3'}));
    const dialog = await screen.findByRole('dialog');
    const view = within(dialog).getByRole('group', {
      name: 'Ring, image 1 of 3',
    });

    fireEvent.keyDown(view, {key: 'ArrowRight'});
    expect(
      await screen.findByRole('dialog', {name: 'Ring, image 2 of 3'}),
    ).toBeInTheDocument();

    const zoomed = screen.getByRole('group', {name: 'Ring, image 2 of 3'});
    fireEvent.keyDown(zoomed, {key: '+'});
    expect(
      within(screen.getByRole('dialog')).getByText('150%'),
    ).toBeInTheDocument();
    fireEvent.keyDown(zoomed, {key: 'ArrowRight'});
    expect(
      screen.getByRole('dialog', {name: 'Ring, image 2 of 3'}),
    ).toBeInTheDocument();

    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Zoom out',
      }),
    );
    expect(
      within(screen.getByRole('dialog')).getByText('100%'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Zoom out',
      }),
    ).toBeDisabled();
  });

  describe('hover zoom with a fine pointer', () => {
    let loads: Array<() => void>;

    beforeEach(() => {
      loads = [];
      // Pointer tracking is batched per animation frame; run frames at once so
      // the tests do not depend on frame timing under load.
      vi.stubGlobal(
        'requestAnimationFrame',
        (callback: FrameRequestCallback) => {
          callback(0);
          return 0;
        },
      );
      vi.stubGlobal('cancelAnimationFrame', () => {});
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query.includes('pointer: fine'),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));
      vi.stubGlobal(
        'Image',
        class {
          decoding = '';
          onload: (() => void) | null = null;
          onerror: (() => void) | null = null;
          set src(_value: string) {
            loads.push(() => this.onload?.());
          }
        },
      );
    });

    it('fetches the larger image on the first hover only and shows it once loaded', () => {
      render(<ProductMediaGallery images={images(1)} title="Ring" />);
      const area = document.querySelector<HTMLElement>('[data-zoom]')!;
      expect(loads).toHaveLength(0);

      fireEvent.pointerEnter(area, {
        pointerType: 'mouse',
        clientX: 10,
        clientY: 10,
      });
      expect(loads).toHaveLength(1);
      expect(area).toHaveAttribute('data-zoom', 'off');

      act(() => loads[0]());
      fireEvent.pointerMove(area, {
        pointerType: 'mouse',
        clientX: 20,
        clientY: 20,
      });
      return waitFor(() => expect(area).toHaveAttribute('data-zoom', 'on'));
    });

    it('is dismissed with Escape without moving the pointer, and returns on the next hover', async () => {
      render(<ProductMediaGallery images={images(1)} title="Ring" />);
      const area = document.querySelector<HTMLElement>('[data-zoom]')!;
      fireEvent.pointerEnter(area, {pointerType: 'mouse'});
      act(() => loads[0]());
      fireEvent.pointerMove(area, {pointerType: 'mouse'});
      await waitFor(() => expect(area).toHaveAttribute('data-zoom', 'on'));

      fireEvent.keyDown(document, {key: 'Escape'});
      await waitFor(() => expect(area).toHaveAttribute('data-zoom', 'off'));

      fireEvent.pointerLeave(area);
      fireEvent.pointerEnter(area, {pointerType: 'mouse'});
      fireEvent.pointerMove(area, {pointerType: 'mouse'});
      await waitFor(() => expect(area).toHaveAttribute('data-zoom', 'on'));
      expect(loads).toHaveLength(1);
    });

    describe('goes back to the plain image', () => {
      async function zoomIn() {
        render(
          <>
            <ProductMediaGallery images={images(1)} title="Ring" />
            <p data-testid="elsewhere" />
          </>,
        );
        const area = document.querySelector<HTMLElement>('[data-zoom]');
        if (!area) throw new Error('No zoom area');
        fireEvent.pointerEnter(area, {pointerType: 'mouse', clientX: 10, clientY: 10});
        act(() => loads[0]());
        fireEvent.pointerMove(area, {pointerType: 'mouse', clientX: 20, clientY: 20});
        await waitFor(() => expect(area).toHaveAttribute('data-zoom', 'on'));
        return area;
      }

      it('when the pointer leaves the image', async () => {
        const area = await zoomIn();
        fireEvent.pointerLeave(area);
        await waitFor(() => expect(area).toHaveAttribute('data-zoom', 'off'));
      });

      it('when the pointer moves over the rest of the page, even if the leave was missed', async () => {
        const area = await zoomIn();
        // Moving over the image itself keeps the zoom.
        fireEvent.pointerMove(area, {pointerType: 'mouse', clientX: 30, clientY: 30});
        expect(area).toHaveAttribute('data-zoom', 'on');

        fireEvent.pointerMove(screen.getByTestId('elsewhere'), {pointerType: 'mouse'});
        await waitFor(() => expect(area).toHaveAttribute('data-zoom', 'off'));
      });

      it('when the mouse leaves the browser window', async () => {
        const area = await zoomIn();
        fireEvent.mouseOut(area, {relatedTarget: null});
        await waitFor(() => expect(area).toHaveAttribute('data-zoom', 'off'));
      });

      it('when the window loses focus (another app or a screenshot tool)', async () => {
        const area = await zoomIn();
        fireEvent.blur(window);
        await waitFor(() => expect(area).toHaveAttribute('data-zoom', 'off'));
      });

      it('when the tab is hidden', async () => {
        const area = await zoomIn();
        vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
        fireEvent(document, new Event('visibilitychange'));
        await waitFor(() => expect(area).toHaveAttribute('data-zoom', 'off'));
      });

      it('and zooms again on the next hover', async () => {
        const area = await zoomIn();
        fireEvent.blur(window);
        await waitFor(() => expect(area).toHaveAttribute('data-zoom', 'off'));
        fireEvent.pointerEnter(area, {pointerType: 'mouse', clientX: 10, clientY: 10});
        fireEvent.pointerMove(area, {pointerType: 'mouse', clientX: 20, clientY: 20});
        await waitFor(() => expect(area).toHaveAttribute('data-zoom', 'on'));
      });
    });

    it('does not zoom on touch', () => {
      render(<ProductMediaGallery images={images(1)} title="Ring" />);
      const area = document.querySelector<HTMLElement>('[data-zoom]')!;
      fireEvent.pointerEnter(area, {pointerType: 'touch'});
      expect(loads).toHaveLength(0);
    });
  });
});

describe('ProductMediaGallery with a 3D model', () => {
  it('opens on the photos, with the 3D entry second in the rail and its own tile', () => {
    const {container} = render(
      <ProductMediaGallery images={images(2)} title="Ring" model={model} />,
    );
    expect(container.querySelector('model-viewer')).toBeNull();
    const rail = screen.getByRole('navigation', {name: 'Jump to an image'});
    expect(within(rail).getAllByRole('button')[1]).toHaveAccessibleName(
      'Show the 3D view',
    );
    expect(frames(container).map((frame) => frame.dataset.kind)).toEqual([
      'image',
      'model',
      'image',
    ]);
  });

  it('shows a sized poster until the shopper asks for the viewer', () => {
    const {container} = render(
      <ProductMediaGallery images={images(1)} title="Ring" model={model} />,
    );
    const poster = container.querySelector('[data-kind="model"] img');
    expect(
      new URL(poster?.getAttribute('src') ?? '').searchParams.get('width'),
    ).toBe('900');
    expect(
      screen.getByRole('button', {name: 'Rotate in 3D'}),
    ).toBeInTheDocument();
  });

  it('loads the viewer with wheel zoom blocked and touch zoom enabled', async () => {
    const {container} = render(
      <ProductMediaGallery images={images(1)} title="Ring" model={model} />,
    );
    fireEvent.click(screen.getByRole('button', {name: 'Rotate in 3D'}));
    const viewer = await waitFor(() => {
      const element = container.querySelector('model-viewer');
      expect(element).not.toBeNull();
      return element as HTMLElement;
    });
    expect(viewer).not.toHaveAttribute('disable-zoom');
    expect(viewer).toHaveAttribute('touch-action', 'pan-y');
    expect(viewer).toHaveAttribute('alt', model.altText);
  });

  it('shows a loading indicator in the tile until the model has loaded', async () => {
    const {container} = render(
      <ProductMediaGallery images={images(1)} title="Ring" model={model} />,
    );
    fireEvent.click(screen.getByRole('button', {name: 'Rotate in 3D'}));
    const viewer = await waitFor(() => {
      const element = container.querySelector('model-viewer');
      expect(element).not.toBeNull();
      return element as HTMLElement;
    });
    expect(
      screen.getByRole('status', {name: 'Loading the 3D view…'}),
    ).toBeInTheDocument();

    finishLoading(viewer);

    await waitFor(() =>
      expect(
        screen.queryByRole('status', {name: 'Loading the 3D view…'}),
      ).not.toBeInTheDocument(),
    );
  });

  it('shows a clear message when the selected option cannot be shown on the model', () => {
    render(
      <ProductMediaGallery
        images={images(1)}
        title="Ring"
        model={model}
        selectedColor="Blue"
        defaultColor="Gold"
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'This option cannot be previewed in 3D. Showing the default finish.',
    );
  });

  it('has no unsupported message for a supported metal colour', () => {
    render(
      <ProductMediaGallery
        images={images(1)}
        title="Ring"
        model={model}
        selectedColor="Silver"
        defaultColor="Gold"
      />,
    );
    expect(
      screen.queryByText(/cannot be previewed in 3D/),
    ).not.toBeInTheDocument();
  });

  async function openViewer(container: HTMLElement) {
    fireEvent.click(screen.getByRole('button', {name: 'Rotate in 3D'}));
    return waitFor(() => {
      const element = container.querySelector('model-viewer');
      expect(element).not.toBeNull();
      return element as HTMLElement;
    });
  }

  it('replaces the drag hint with the message while the 3D view is open (US-012)', async () => {
    const {container, rerender} = render(
      <ProductMediaGallery images={images(1)} title="Ring" model={model} selectedColor="Blue" defaultColor="Gold" />,
    );
    await openViewer(container);
    expect(screen.getByText(/cannot be previewed in 3D/)).toBeInTheDocument();
    expect(screen.queryByText('Drag to turn the piece')).not.toBeInTheDocument();

    rerender(
      <ProductMediaGallery images={images(1)} title="Ring" model={model} selectedColor="Silver" defaultColor="Gold" />,
    );
    expect(screen.queryByText(/cannot be previewed in 3D/)).not.toBeInTheDocument();
    expect(screen.getByText('Drag to turn the piece')).toBeInTheDocument();
  });

  it('passes the selected colour on to the 3D model (US-012)', async () => {
    const {container} = render(
      <ProductMediaGallery images={images(1)} title="Ring" model={model} selectedColor="Silver" defaultColor="Gold" />,
    );
    const viewer = await openViewer(container);
    const setBaseColorFactor = vi.fn();
    Object.assign(viewer, {
      model: {
        materials: [
          {pbrMetallicRoughness: {baseColorFactor: [1, 1, 1, 1], baseColorTexture: null, setBaseColorFactor}},
        ],
      },
    });
    finishLoading(viewer);

    await waitFor(() => expect(setBaseColorFactor).toHaveBeenCalledWith('#bfc2c5'));
  });

  it('falls back to the photos when the model fails to load', async () => {
    const {container} = render(
      <ProductMediaGallery images={images(2)} title="Ring" model={model} />,
    );
    fireEvent.click(screen.getByRole('button', {name: 'Rotate in 3D'}));
    const viewer = await waitFor(() => {
      const element = container.querySelector('model-viewer');
      expect(element).not.toBeNull();
      return element as HTMLElement;
    });
    fireEvent(viewer, new Event('error'));
    await waitFor(() =>
      expect(container.querySelector('[data-kind="model"]')).toBeNull(),
    );
    expect(
      screen.queryByRole('button', {name: 'Show the 3D view'}),
    ).not.toBeInTheDocument();
    expect(frames(container)).toHaveLength(2);
  });

  it('shows the model alone when there are no photos and does not hold the page', () => {
    const onLeadReady = vi.fn();
    render(
      <ProductMediaGallery
        images={[]}
        title="Ring"
        model={model}
        onLeadReady={onLeadReady}
      />,
    );
    expect(
      screen.getByRole('button', {name: 'Rotate in 3D'}),
    ).toBeInTheDocument();
    expect(onLeadReady).toHaveBeenCalled();
  });

  it('has no 3D entry without a model', () => {
    render(<ProductMediaGallery images={images(2)} title="Ring" />);
    expect(
      screen.queryByRole('button', {name: 'Show the 3D view'}),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', {name: 'Rotate in 3D'}),
    ).not.toBeInTheDocument();
  });
});

const LANGUAGE = {en: 'EN', pt: 'PT_PT', fr: 'FR'} as const;

const TEXT = {
  en: {
    gallery: 'Product images',
    showImage: 'Show image 1 of 3',
    zoom: 'Zoom image 1 of 3',
    show3d: 'Show the 3D view',
    noImage: 'No image available',
  },
  pt: {
    gallery: 'Imagens do produto',
    showImage: 'Mostrar imagem 1 de 3',
    zoom: 'Ampliar imagem 1 de 3',
    show3d: 'Mostrar a vista 3D',
    noImage: 'Imagem indisponível',
  },
  fr: {
    gallery: 'Images du produit',
    showImage: 'Afficher l’image 1 sur 3',
    zoom: 'Agrandir l’image 1 sur 3',
    show3d: 'Afficher la vue 3D',
    noImage: 'Aucune image disponible',
  },
} as const;

describe('ProductMediaGallery in each language', () => {
  it.each(Object.keys(TEXT) as LocaleCode[])(
    '%s: gallery, rail, zoom and empty-state labels',
    (code) => {
      const wrap = (ui: React.ReactNode) => (
        <LocaleContext.Provider
          value={toAppLocale({language: LANGUAGE[code], country: 'US'})}
        >
          {ui}
        </LocaleContext.Provider>
      );
      const {unmount} = render(
        wrap(
          <ProductMediaGallery images={images(2)} title="Ring" model={model} />,
        ),
      );
      expect(
        screen.getByRole('region', {name: TEXT[code].gallery}),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', {name: TEXT[code].showImage}),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', {name: TEXT[code].zoom}),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', {name: TEXT[code].show3d}),
      ).toBeInTheDocument();
      unmount();

      render(wrap(<ProductMediaGallery images={[]} title="Ring" />));
      expect(screen.getByText(TEXT[code].noImage)).toBeInTheDocument();
    },
  );
});

describe('ProductMediaGallery unsupported 3D colour in each language (US-012)', () => {
  it.each([
    ['en', 'This option cannot be previewed in 3D. Showing the default finish.'],
    ['pt', 'Esta opção não pode ser mostrada em 3D. A mostrar o acabamento predefinido.'],
    ['fr', 'Cette option ne peut pas être affichée en 3D. Affichage de la finition par défaut.'],
  ] as const)('%s', (code, message) => {
    render(
      <LocaleContext.Provider value={toAppLocale({language: LANGUAGE[code], country: 'US'})}>
        <ProductMediaGallery images={images(1)} title="Ring" model={model} selectedColor="Blue" defaultColor="Gold" />
      </LocaleContext.Provider>,
    );
    expect(screen.getByRole('status')).toHaveTextContent(message);
  });
});
