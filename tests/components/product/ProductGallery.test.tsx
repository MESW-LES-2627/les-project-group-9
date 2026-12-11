import {forwardRef, type ImgHTMLAttributes} from 'react';
import {fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {ProductGallery} from '~/components/product/ProductGallery';
import {LocaleContext, toAppLocale, type LocaleCode} from '~/lib/i18n';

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
  CartForm: () => null,
}));

vi.mock('@google/model-viewer', () => ({}));

afterEach(() => {
  vi.restoreAllMocks();
});

const images = [
  {id: 'image-1', url: '/image-1.jpg', altText: 'Gold ring'},
  {id: 'image-2', url: '/image-2.jpg', altText: 'Silver ring'},
  {id: 'image-3', url: '/image-3.jpg', altText: 'Rose ring'},
];

describe('ProductGallery', () => {
  it('shows the selected variant image', () => {
    render(
      <ProductGallery images={images} variantImage={images[1]} title="Ring" />,
    );

    expect(screen.getByRole('img', {name: 'Silver ring'})).toHaveAttribute(
      'src',
      '/image-2.jpg',
    );
  });

  it('prioritizes the main image and signals when it is ready', () => {
    const onMainImageReady = vi.fn();
    render(
      <ProductGallery
        images={images}
        variantImage={images[0]}
        title="Ring"
        onMainImageReady={onMainImageReady}
      />,
    );

    const main = screen.getByRole('img', {name: 'Gold ring'});
    expect(main).toHaveAttribute('loading', 'eager');
    expect(main).toHaveAttribute('fetchpriority', 'high');

    fireEvent.load(main);

    expect(onMainImageReady).toHaveBeenCalled();
  });

  it('signals readiness when the main image fails', () => {
    const onMainImageReady = vi.fn();
    render(
      <ProductGallery
        images={images}
        variantImage={images[0]}
        title="Ring"
        onMainImageReady={onMainImageReady}
      />,
    );

    fireEvent.error(screen.getByRole('img', {name: 'Gold ring'}));

    expect(onMainImageReady).toHaveBeenCalled();
  });

  it('signals readiness for a cached image before hydration events fire', () => {
    const complete = vi
      .spyOn(HTMLImageElement.prototype, 'complete', 'get')
      .mockReturnValue(true);
    const onMainImageReady = vi.fn();

    render(
      <ProductGallery
        images={images}
        variantImage={images[0]}
        title="Ring"
        onMainImageReady={onMainImageReady}
      />,
    );

    expect(onMainImageReady).toHaveBeenCalled();
    complete.mockRestore();
  });

  it('jumps back to the variant image after the shopper browses the gallery', () => {
    const {rerender} = render(
      <ProductGallery images={images} variantImage={images[0]} title="Ring" />,
    );

    fireEvent.click(screen.getByRole('button', {name: 'Show image 2 of 3'}));
    expect(screen.getByRole('img', {name: 'Silver ring'})).toHaveAttribute(
      'src',
      '/image-2.jpg',
    );

    rerender(
      <ProductGallery images={images} variantImage={images[2]} title="Ring" />,
    );

    expect(screen.getByRole('img', {name: 'Rose ring'})).toHaveAttribute(
      'src',
      '/image-3.jpg',
    );
  });

  it('falls back to the first image when the variant has no image', () => {
    render(<ProductGallery images={images} variantImage={null} title="Ring" />);

    expect(screen.getByRole('img', {name: 'Gold ring'})).toHaveAttribute(
      'src',
      '/image-1.jpg',
    );
  });

  it('falls back to the first image when the variant image is not in the gallery', () => {
    render(
      <ProductGallery
        images={images}
        variantImage={{
          id: 'image-99',
          url: '/image-99.jpg',
          altText: 'Variant only image',
        }}
        title="Ring"
      />,
    );

    expect(screen.getByRole('img', {name: 'Gold ring'})).toHaveAttribute(
      'src',
      '/image-1.jpg',
    );
  });

  it('hides the thumbnails when the product has a single image', () => {
    render(
      <ProductGallery
        images={[images[0]]}
        variantImage={images[0]}
        title="Ring"
      />,
    );

    expect(
      screen.queryByRole('button', {name: /Show image/}),
    ).not.toBeInTheDocument();
  });

  it('says there is no image when the product has neither images nor a model', () => {
    render(<ProductGallery images={[]} variantImage={null} title="Ring" />);

    expect(screen.getByText('No image available')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows no 3D entry when the product has no model', () => {
    render(<ProductGallery images={images} variantImage={images[0]} title="Ring" />);

    expect(
      screen.queryByRole('button', {name: 'Show the 3D view'}),
    ).not.toBeInTheDocument();
    // The image gallery is the fallback, with no 3D/AR control in the media area.
    expect(screen.getByRole('img', {name: 'Gold ring'})).toHaveAttribute(
      'src',
      '/image-1.jpg',
    );
    expect(
      screen.queryByRole('button', {name: /view in your space|try on/i}),
    ).not.toBeInTheDocument();
  });
});

const model = {
  url: 'https://cdn.example/signet-ring.glb',
  altText: 'Round Signet Ring 3D model',
  previewImageUrl: 'https://cdn.example/poster.jpg',
};

async function findViewer(container: HTMLElement): Promise<HTMLElement> {
  return waitFor(() => {
    const viewer = container.querySelector('model-viewer');
    expect(viewer).not.toBeNull();
    return viewer as HTMLElement;
  });
}

describe('ProductGallery with a 3D model', () => {
  it('opens on the photos, with the 3D entry after the image thumbnails', () => {
    const {container} = render(
      <ProductGallery
        images={images}
        variantImage={images[0]}
        title="Ring"
        model={model}
      />,
    );

    // The photo is the main media; the viewer is opt-in (owner decision,
    // 2026-11-26, overriding US-011's AC1).
    expect(screen.getByRole('img', {name: 'Gold ring'})).toHaveAttribute(
      'src',
      '/image-1.jpg',
    );
    expect(container.querySelector('model-viewer')).toBeNull();

    // The 3D entry is the LAST thumbnail.
    const entries = container.querySelectorAll('ul li');
    expect(entries).toHaveLength(images.length + 1);
    expect(
      within(entries[entries.length - 1] as HTMLElement).getByRole('button', {
        name: 'Show the 3D view',
      }),
    ).toBeInTheDocument();
  });

  it('shows the viewer after the shopper picks the 3D entry', async () => {
    const {container} = render(
      <ProductGallery
        images={images}
        variantImage={images[0]}
        title="Ring"
        model={model}
      />,
    );

    fireEvent.click(screen.getByRole('button', {name: 'Show the 3D view'}));

    const viewer = await findViewer(container);

    expect(viewer).toHaveAttribute('src', 'https://cdn.example/signet-ring.glb');
    expect(viewer).toHaveAttribute('poster', 'https://cdn.example/poster.jpg');
    expect(viewer).toHaveAttribute('camera-controls');

    // Sizing regression guard: React 18 writes className on a custom element
    // as a literal attribute CSS ignores, so the size must come as a style.
    expect((viewer as HTMLElement).style.width).toBe('100%');
    expect((viewer as HTMLElement).style.height).toBe('100%');
  });

  it('returns to the viewer after browsing the images', async () => {
    const {container} = render(
      <ProductGallery
        images={images}
        variantImage={images[0]}
        title="Ring"
        model={model}
      />,
    );

    fireEvent.click(screen.getByRole('button', {name: 'Show the 3D view'}));
    await findViewer(container);

    fireEvent.click(screen.getByRole('button', {name: 'Show image 2 of 3'}));
    expect(screen.getByRole('img', {name: 'Silver ring'})).toHaveAttribute(
      'src',
      '/image-2.jpg',
    );
    expect(container.querySelector('model-viewer')).toBeNull();

    fireEvent.click(screen.getByRole('button', {name: 'Show the 3D view'}));
    await findViewer(container);
  });

  it('falls back to the images when the model fails to load', async () => {
    const {container} = render(
      <ProductGallery
        images={images}
        variantImage={images[0]}
        title="Ring"
        model={model}
      />,
    );

    fireEvent.click(screen.getByRole('button', {name: 'Show the 3D view'}));

    const viewer = await findViewer(container);

    fireEvent(viewer, new Event('error'));

    // The variant image becomes the main media and the 3D entry disappears.
    expect(screen.getByRole('img', {name: 'Gold ring'})).toHaveAttribute(
      'src',
      '/image-1.jpg',
    );
    expect(
      screen.queryByRole('button', {name: 'Show the 3D view'}),
    ).not.toBeInTheDocument();
    expect(container.querySelector('model-viewer')).toBeNull();
    expect(screen.queryByText(/error/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', {name: /view in your space|try on/i}),
    ).not.toBeInTheDocument();
  });

  it('marks only the picked entry as current', async () => {
    const {container} = render(
      <ProductGallery
        images={images}
        variantImage={images[0]}
        title="Ring"
        model={model}
      />,
    );

    const entry = screen.getByRole('button', {name: 'Show the 3D view'});
    const firstImage = screen.getByRole('button', {name: 'Show image 1 of 3'});
    expect(entry).toHaveAttribute('aria-current', 'false');
    expect(firstImage).toHaveAttribute('aria-current', 'true');

    fireEvent.click(entry);
    await findViewer(container);

    expect(entry).toHaveAttribute('aria-current', 'true');
    expect(firstImage).toHaveAttribute('aria-current', 'false');
  });

  it('shows the thumbnail strip for a single image plus the model', () => {
    render(
      <ProductGallery
        images={[images[0]]}
        variantImage={images[0]}
        title="Ring"
        model={model}
      />,
    );

    expect(
      screen.getByRole('button', {name: 'Show image 1 of 1'}),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: 'Show the 3D view'}),
    ).toBeInTheDocument();
  });

  it('uses the product title as alt text when the model has none', async () => {
    const {container} = render(
      <ProductGallery
        images={images}
        variantImage={images[0]}
        title="Round Signet Ring"
        model={{...model, altText: ''}}
      />,
    );

    fireEvent.click(screen.getByRole('button', {name: 'Show the 3D view'}));

    const viewer = await findViewer(container);

    expect(viewer).toHaveAttribute('alt', 'Round Signet Ring');
  });

  it('follows the variant image after a swatch change while in 3D', async () => {
    const {rerender, container} = render(
      <ProductGallery
        images={images}
        variantImage={images[0]}
        title="Ring"
        model={model}
      />,
    );

    fireEvent.click(screen.getByRole('button', {name: 'Show the 3D view'}));
    await findViewer(container);

    rerender(
      <ProductGallery
        images={images}
        variantImage={images[1]}
        title="Ring"
        model={model}
      />,
    );

    // The swatch change jumps back to the variant image, as before the model.
    expect(screen.getByRole('img', {name: 'Silver ring'})).toHaveAttribute(
      'src',
      '/image-2.jpg',
    );
    expect(container.querySelector('model-viewer')).toBeNull();
  });
});

const LANGUAGE = {en: 'EN', pt: 'PT_PT', fr: 'FR'} as const;

const TEXT = {
  en: {show3d: 'Show the 3D view', showImage: 'Show image 1 of 3', noImage: 'No image available'},
  pt: {show3d: 'Mostrar a vista 3D', showImage: 'Mostrar imagem 1 de 3', noImage: 'Imagem indisponível'},
  fr: {show3d: 'Afficher la vue 3D', showImage: 'Afficher l’image 1 sur 3', noImage: 'Aucune image disponible'},
} as const;

function inLocale(code: LocaleCode, ui: React.ReactNode) {
  return render(
    <LocaleContext.Provider
      value={toAppLocale({language: LANGUAGE[code], country: 'US'})}
    >
      {ui}
    </LocaleContext.Provider>,
  );
}

describe('ProductGallery in each language', () => {
  it.each(Object.keys(TEXT) as LocaleCode[])(
    '%s: thumbnail, 3D entry and empty-state labels',
    (code) => {
      const {unmount} = inLocale(
        code,
        <ProductGallery
          images={images}
          variantImage={images[0]}
          title="Ring"
          model={model}
        />,
      );

      expect(
        screen.getByRole('button', {name: TEXT[code].showImage}),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', {name: TEXT[code].show3d})).toHaveTextContent('3D');
      unmount();

      inLocale(code, <ProductGallery images={[]} variantImage={null} title="Ring" />);
      expect(screen.getByText(TEXT[code].noImage)).toBeInTheDocument();
    },
  );
});
