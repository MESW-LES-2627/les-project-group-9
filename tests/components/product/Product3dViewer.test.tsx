import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type {Product3dModel} from '~/lib/model3d';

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

    fireEvent(viewer, new Event('load'));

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
    fireEvent(viewer, new Event('load'));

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
