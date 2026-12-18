import {useEffect, useRef, useState, type CSSProperties} from 'react';
import type {Product3dModel} from '~/lib/model3d';
import {resolveModelColor} from '~/lib/model3d-color';
import {useTranslation} from '~/lib/i18n';

type Props = {
  model: Product3dModel;
  title: string;
  selectedColor?: string | null;
  defaultColor?: string | null;
  /**
   * Notified when the viewer script or the model itself fails to load, so the gallery can fall back to the images.
   */
  onError?: () => void;
  /**
   * Keeps the wheel scrolling the page while touch pinch still zooms the model.
   */
  disableWheelZoom?: boolean;
};

type ModelViewerPbr = {
  baseColorFactor: ReadonlyArray<number>;
  baseColorTexture: {
    texture: unknown;
    setTexture: (texture: unknown) => void;
  } | null;
  setBaseColorFactor: (rgba: string | number[]) => void;
};

type ModelViewerMaterial = {
  isLoaded?: boolean;
  pbrMetallicRoughness?: ModelViewerPbr | null;
};

type ModelViewerElement = HTMLElement & {
  loaded?: boolean;
  model?: {materials?: ReadonlyArray<ModelViewerMaterial>} | null;
};

type MaterialSnapshot = {
  factor: number[];
  texture: unknown;
};

const ModelViewer = 'model-viewer' as unknown as React.FC<{
  alt?: string;
  'camera-controls'?: string;
  'camera-orbit'?: string;
  'touch-action'?: string;
  'max-camera-orbit'?: string;
  poster?: string;
  src?: string;
  style?: CSSProperties;
}>;

let viewerLoaded = false;

async function loadModelViewer(): Promise<void> {
  if (!viewerLoaded) {
    await import('@google/model-viewer');
    viewerLoaded = true;
  }
}

export function Product3dViewer({
  model,
  title,
  selectedColor,
  defaultColor,
  onError,
  disableWheelZoom = false,
}: Props) {
  const [scriptReady, setScriptReady] = useState(viewerLoaded);
  const [modelReady, setModelReady] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const originalMaterialsRef = useRef<WeakMap<
    ModelViewerMaterial,
    MaterialSnapshot
  > | null>(null);

  // Load the viewer lazily
  useEffect(() => {
    if (viewerLoaded) return;
    let cancelled = false;
    loadModelViewer()
      .then(() => {
        if (!cancelled) setScriptReady(true);
      })
      .catch(() => {
        // A failure after leaving the 3D view must not hide the entry the
        // shopper never saw fail.
        if (!cancelled) onError?.();
      });
    return () => {
      cancelled = true;
    };
  }, [onError]);

  useEffect(() => {
    const viewer = containerRef.current?.querySelector(
      'model-viewer',
    ) as ModelViewerElement | null;
    if (!viewer || !scriptReady) return;
    const handleLoad = () => setModelReady(true);
    const handleError = () => onError?.();
    viewer.addEventListener('load', handleLoad);
    viewer.addEventListener('error', handleError);
    if (viewer.loaded) setModelReady(true);
    const blockWheelZoom = disableWheelZoom
      ? (event: WheelEvent) => event.stopPropagation()
      : null;
    if (blockWheelZoom) {
      viewer.addEventListener('wheel', blockWheelZoom, {
        capture: true,
        passive: true,
      });
    }
    return () => {
      viewer.removeEventListener('load', handleLoad);
      viewer.removeEventListener('error', handleError);
      if (blockWheelZoom) {
        viewer.removeEventListener('wheel', blockWheelZoom, {capture: true});
      }
    };
  }, [scriptReady, onError, disableWheelZoom]);

  useEffect(() => {
    if (!modelReady) return;
    const viewer = containerRef.current?.querySelector(
      'model-viewer',
    ) as ModelViewerElement | null;
    const materials = viewer?.model?.materials ?? [];
    if (materials.length === 0) return;
    const color = resolveModelColor(selectedColor, defaultColor);
    const tone = color.kind === 'override' ? color.tone : null;
    const originals =
      originalMaterialsRef.current ??
      (originalMaterialsRef.current = new WeakMap());
    for (const material of materials) {
      if (material.isLoaded === false) continue;
      try {
        const pbr = material.pbrMetallicRoughness;
        if (!pbr) continue;
        let original = originals.get(material);
        if (!original) {
          original = {
            factor: [...pbr.baseColorFactor],
            texture: pbr.baseColorTexture?.texture ?? null,
          };
          originals.set(material, original);
        }
        if (tone) {
          pbr.baseColorTexture?.setTexture(null);
          pbr.setBaseColorFactor(tone);
        } else {
          pbr.baseColorTexture?.setTexture(original.texture);
          pbr.setBaseColorFactor(original.factor);
        }
      } catch {
        // Keep the material untouched if the viewer scene graph is unavailable.
      }
    }
  }, [modelReady, selectedColor, defaultColor]);

  const altText = model.altText || title;

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full"
      aria-busy={!modelReady}
    >
      {/* The poster keeps the media area filled while the viewer chunk loads. */}
      {!scriptReady && model.previewImageUrl ? (
        <img
          src={model.previewImageUrl}
          alt={altText}
          className="h-full w-full object-cover"
        />
      ) : null}
      {scriptReady ? (
        <ModelViewer
          src={model.url}
          poster={model.previewImageUrl ?? undefined}
          camera-controls=""
          camera-orbit="0deg 75deg 141%"
          max-camera-orbit="auto auto 300%"
          {...(disableWheelZoom ? {'touch-action': 'pan-y'} : {})}
          alt={altText}
          style={{width: '100%', height: '100%', display: 'block'}}
        />
      ) : null}
      {!modelReady ? <LoadingIndicator /> : null}
    </div>
  );
}

function LoadingIndicator() {
  const t = useTranslation();
  return (
    <p
      role="status"
      aria-live="polite"
      aria-label={t('product.loading3d')}
      className="pointer-events-none absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-[4px] bg-paper/95 px-4 py-2 text-[11px] font-medium uppercase tracking-widest text-ink shadow-sm"
    >
      <span
        aria-hidden="true"
        className="size-3.5 animate-spin rounded-full border-2 border-primary/30 border-t-primary motion-reduce:animate-none"
      />
      {t('product.loading3d')}
    </p>
  );
}
