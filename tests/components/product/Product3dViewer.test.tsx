import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type {Product3dModel} from '~/lib/model3d';
import {finishLoading} from './support/model-viewer';

const model: Product3dModel = {
  url: 'https://cdn.example/signet-ring.glb',
  altText: 'Round Signet Ring 3D model',
  previewImageUrl: 'https://cdn.example/poster.jpg',
};

/** Resolves or rejects the mocked `import('@google/model-viewer')`. */
let releaseScript: () => void;
let failScript: () => void;

/**
 * Fresh module per test: `Product3dViewer` remembers a loaded script at module
 * level, so without this only the first test would see the loading state.
 */
async function loadViewer() {
  const gate = new Promise<void>((resolve, reject) => {
    releaseScript = resolve;
    failScript = () => reject(new Error('chunk failed'));
  });
  vi.doMock('@google/model-viewer', async () => {
    await gate;
    return {};
  });
  return (await import('~/components/product/Product3dViewer')).Product3dViewer;
}

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.doUnmock('@google/model-viewer');
});

function viewerIn(container: HTMLElement) {
  return container.querySelector('model-viewer');
}

describe('Product3dViewer', () => {
  it('shows the poster and a loading indicator while the viewer script loads, then the viewer', async () => {
    const Product3dViewer = await loadViewer();
    const {container} = render(<Product3dViewer model={model} title="Ring" />);

    expect(
      screen.getByRole('img', {name: 'Round Signet Ring 3D model'}),
    ).toHaveAttribute('src', 'https://cdn.example/poster.jpg');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading the 3D view…',
    );
    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true');
    expect(viewerIn(container)).toBeNull();

    releaseScript();

    const viewer = await waitFor(() => {
      const element = viewerIn(container);
      expect(element).not.toBeNull();
      return element as HTMLElement;
    });
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();

    finishLoading(viewer);

    await waitFor(() =>
      expect(screen.queryByRole('status')).not.toBeInTheDocument(),
    );
    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'false');
  });

  it('shows a loading indicator even when the model has no poster', async () => {
    const Product3dViewer = await loadViewer();
    const {container} = render(
      <Product3dViewer model={{...model, previewImageUrl: null}} title="Ring" />,
    );

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading the 3D view…',
    );

    releaseScript();
    const viewer = await waitFor(() => {
      const element = viewerIn(container);
      expect(element).not.toBeNull();
      return element as HTMLElement;
    });
    expect(viewer).not.toHaveAttribute('poster');
  });

  it('uses the product title for the poster alt text when the model has none', async () => {
    const Product3dViewer = await loadViewer();
    render(
      <Product3dViewer model={{...model, altText: ''}} title="Round Signet Ring" />,
    );

    expect(
      screen.getByRole('img', {name: 'Round Signet Ring'}),
    ).toBeInTheDocument();
  });

  it('reports an error when the viewer script fails to load', async () => {
    const Product3dViewer = await loadViewer();
    const onError = vi.fn();
    const {container} = render(
      <Product3dViewer model={model} title="Ring" onError={onError} />,
    );

    failScript();

    await waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(viewerIn(container)).toBeNull();
  });

  it('ignores a chunk failure after unmounting', async () => {
    const Product3dViewer = await loadViewer();
    const onError = vi.fn();
    const {unmount} = render(
      <Product3dViewer model={model} title="Ring" onError={onError} />,
    );

    unmount();
    failScript();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(onError).not.toHaveBeenCalled();
  });

  it('reports an error when the model itself fails to load', async () => {
    const Product3dViewer = await loadViewer();
    const onError = vi.fn();
    const {container} = render(
      <Product3dViewer model={model} title="Ring" onError={onError} />,
    );
    releaseScript();
    const viewer = await waitFor(() => {
      const element = viewerIn(container);
      expect(element).not.toBeNull();
      return element as HTMLElement;
    });

    fireEvent(viewer, new Event('error'));

    expect(onError).toHaveBeenCalledOnce();
  });

  it('stops listening for model errors after unmounting', async () => {
    const Product3dViewer = await loadViewer();
    const onError = vi.fn();
    const {container, unmount} = render(
      <Product3dViewer model={model} title="Ring" onError={onError} />,
    );
    releaseScript();
    const viewer = await waitFor(() => {
      const element = viewerIn(container);
      expect(element).not.toBeNull();
      return element as HTMLElement;
    });

    unmount();
    fireEvent(viewer, new Event('error'));

    expect(onError).not.toHaveBeenCalled();
  });

  it('blocks wheel zoom without preventing the page scroll, while touch zoom stays enabled', async () => {
    const Product3dViewer = await loadViewer();
    const {container} = render(
      <Product3dViewer model={model} title="Ring" disableWheelZoom />,
    );
    releaseScript();
    const viewer = await waitFor(() => {
      const element = viewerIn(container);
      expect(element).not.toBeNull();
      return element as HTMLElement;
    });
    expect(viewer).not.toHaveAttribute('disable-zoom');
    expect(viewer).toHaveAttribute('touch-action', 'pan-y');

    const child = document.createElement('span');
    viewer.appendChild(child);
    const bubbled = vi.fn();
    container.addEventListener('wheel', bubbled);
    const event = new WheelEvent('wheel', {
      deltaY: 120,
      bubbles: true,
      cancelable: true,
    });
    child.dispatchEvent(event);

    expect(bubbled).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it('applies the selected metal tone and restores the default for unsupported colours', async () => {
    const Product3dViewer = await loadViewer();
    const originalTexture = {};
    const setTexture = vi.fn();
    const setBaseColorFactor = vi.fn();
    const material = {
      isLoaded: true,
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, 1],
        baseColorTexture: {texture: originalTexture, setTexture},
        setBaseColorFactor,
      },
    };
    const {container, rerender} = render(
      <Product3dViewer
        model={model}
        title="Ring"
        selectedColor="Silver"
        defaultColor="Gold"
      />,
    );
    releaseScript();
    const viewer = await waitFor(() => {
      const element = viewerIn(container);
      expect(element).not.toBeNull();
      return element as HTMLElement;
    });
    Object.assign(viewer, {model: {materials: [material]}});
    finishLoading(viewer);

    await waitFor(() =>
      expect(setBaseColorFactor).toHaveBeenCalledWith('#bfc2c5'),
    );
    expect(setTexture).toHaveBeenCalledWith(null);

    setTexture.mockClear();
    setBaseColorFactor.mockClear();
    rerender(
      <Product3dViewer
        model={model}
        title="Ring"
        selectedColor="Blue"
        defaultColor="Gold"
      />,
    );

    await waitFor(() =>
      expect(setBaseColorFactor).toHaveBeenCalledWith([1, 1, 1, 1]),
    );
    expect(setTexture).toHaveBeenCalledWith(originalTexture);
  });

  describe('metal colour (US-012)', () => {
    type Props = {selectedColor?: string | null; defaultColor?: string | null};

    /** A material that changes like model-viewer's: setters update its state. */
    function fakeMaterial({textured = true, factor = [1, 1, 1, 1]} = {}) {
      const pbr = {
        baseColorFactor: factor,
        baseColorTexture: textured ? {texture: {} as unknown, setTexture: vi.fn()} : null,
        setBaseColorFactor: vi.fn((rgba: string | number[]) => {
          pbr.baseColorFactor = typeof rgba === 'string' ? [0, 0, 0, 1] : [...rgba];
        }),
      };
      if (pbr.baseColorTexture) {
        const texture = pbr.baseColorTexture;
        texture.setTexture.mockImplementation((next: unknown) => {
          texture.texture = next;
        });
      }
      return {isLoaded: true as boolean, pbrMetallicRoughness: pbr as typeof pbr | null};
    }

    async function renderLoaded(materials: unknown[], props: Props) {
      const Product3dViewer = await loadViewer();
      const view = render(<Product3dViewer model={model} title="Ring" {...props} />);
      releaseScript();
      const viewer = await waitFor(() => {
        const element = viewerIn(view.container);
        expect(element).not.toBeNull();
        return element as HTMLElement;
      });
      Object.assign(viewer, {model: {materials}});
      finishLoading(viewer);
      return (next: Props) =>
        view.rerender(<Product3dViewer model={model} title="Ring" {...next} />);
    }

    it('restores the original material when the default metal is chosen again', async () => {
      const material = fakeMaterial();
      const pbr = material.pbrMetallicRoughness;
      const texture = pbr?.baseColorTexture?.texture;
      const choose = await renderLoaded([material], {selectedColor: 'Silver', defaultColor: 'Gold'});
      await waitFor(() => expect(pbr?.baseColorTexture?.texture).toBeNull());

      choose({selectedColor: 'Gold', defaultColor: 'Gold'});

      await waitFor(() => expect(pbr?.baseColorTexture?.texture).toBe(texture));
      expect(pbr?.baseColorFactor).toEqual([1, 1, 1, 1]);
    });

    it('restores the material it had before the first change, after several changes', async () => {
      const material = fakeMaterial({factor: [0.9, 0.8, 0.5, 1]});
      const pbr = material.pbrMetallicRoughness;
      const texture = pbr?.baseColorTexture?.texture;
      const choose = await renderLoaded([material], {selectedColor: 'Silver', defaultColor: 'Gold'});
      await waitFor(() => expect(pbr?.setBaseColorFactor).toHaveBeenCalledWith('#bfc2c5'));

      choose({selectedColor: 'Rose gold', defaultColor: 'Gold'});
      await waitFor(() => expect(pbr?.setBaseColorFactor).toHaveBeenCalledWith('#d3a08a'));
      choose({selectedColor: 'Gold', defaultColor: 'Gold'});

      await waitFor(() => expect(pbr?.baseColorFactor).toEqual([0.9, 0.8, 0.5, 1]));
      expect(pbr?.baseColorTexture?.texture).toBe(texture);
    });

    it('changes every material it can and leaves the others alone', async () => {
      const notLoaded = {...fakeMaterial(), isLoaded: false};
      const noPbr = {...fakeMaterial(), pbrMetallicRoughness: null};
      const untextured = fakeMaterial({textured: false});
      const broken = fakeMaterial();
      broken.pbrMetallicRoughness?.setBaseColorFactor.mockImplementation(() => {
        throw new Error('scene graph gone');
      });
      const last = fakeMaterial();

      await renderLoaded([notLoaded, noPbr, broken, untextured, last], {
        selectedColor: 'Silver',
        defaultColor: 'Gold',
      });

      // Every material after the broken one still changes.
      await waitFor(() => expect(last.pbrMetallicRoughness?.setBaseColorFactor).toHaveBeenCalledWith('#bfc2c5'));
      expect(untextured.pbrMetallicRoughness?.setBaseColorFactor).toHaveBeenCalledWith('#bfc2c5');
      expect(notLoaded.pbrMetallicRoughness?.setBaseColorFactor).not.toHaveBeenCalled();
      expect(notLoaded.pbrMetallicRoughness?.baseColorTexture?.setTexture).not.toHaveBeenCalled();
    });

    it('touches no material before the model has loaded', async () => {
      const Product3dViewer = await loadViewer();
      const material = fakeMaterial();
      const {container} = render(
        <Product3dViewer model={model} title="Ring" selectedColor="Silver" defaultColor="Gold" />,
      );
      releaseScript();
      const viewer = await waitFor(() => {
        const element = viewerIn(container);
        expect(element).not.toBeNull();
        return element as HTMLElement;
      });
      Object.assign(viewer, {model: {materials: [material]}});

      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(material.pbrMetallicRoughness?.setBaseColorFactor).not.toHaveBeenCalled();
    });
  });

  it('shows the viewer at once when the script was already loaded', async () => {
    const Product3dViewer = await loadViewer();
    const first = render(<Product3dViewer model={model} title="Ring" />);
    releaseScript();
    await waitFor(() => expect(viewerIn(first.container)).not.toBeNull());
    first.unmount();

    const {container} = render(<Product3dViewer model={model} title="Ring" />);

    // Same module instance: no poster flash on the second product.
    expect(viewerIn(container)).not.toBeNull();
  });
});
