import {lazy, Suspense, useCallback, useEffect, useRef, useState} from 'react';
import {Image} from '@shopify/hydrogen';
import type {CatalogImage} from '~/lib/jeweliette-catalog';
import type {Product3dModel} from '~/lib/model3d';
import {resolveModelColor} from '~/lib/model3d-color';
import {useTranslation} from '~/lib/i18n';
import {MEDIA, mediaMatches} from '~/lib/media-query';
import {Icon} from '~/components/shared/Icon';
import {Product3dViewer} from '~/components/product/Product3dViewer';
import {
  cdnImageUrl,
  galleryCells,
  imageKey,
  mediaSequence,
  railProgress,
  type GalleryCell,
  type MediaItem,
} from '~/lib/product-page/media';

// Fetched the first time the zoom view opens, not with the page.
const ProductZoomViewer = lazy(() =>
  import('~/components/product/ProductZoomViewer').then((module) => ({
    default: module.ProductZoomViewer,
  })),
);

type Props = {
  /** Product images in display order (selected variant image first). */
  images: CatalogImage[];
  model?: Product3dModel | null;
  selectedColor?: string | null;
  defaultColor?: string | null;
  title: string;
  /** Called once the lead image has loaded and decoded (the page's loading gate). */
  onLeadReady?: () => void;
};

/** React 18 does not know `fetchPriority`; the lowercase attribute is passed through. */
const HIGH_PRIORITY = {fetchpriority: 'high'} as Record<string, string>;
const LOW_PRIORITY = {fetchpriority: 'low'} as Record<string, string>;

/** Size of the rail thumbnails (CSS px), requested at 2x. */
const RAIL_THUMB = 44;

/**
 * Product gallery (US-079), replacing the thumbnail-and-main-image gallery.
 *
 * Desktop (lg+): the first image spans the image area, then pairs; an odd
 * last item spans its row (rules in lib/product-page/media). A sticky rail of
 * thumbnails tracks the image crossing the viewport's centre line and scrolls
 * to an image when clicked. Each image drifts gently inside its frame on a CSS
 * view timeline (`.pdp-parallax` in tailwind.css); Firefox, phones and reduced
 * motion get still images.
 *
 * Phones and tablets: a horizontal strip with native proximity scroll-snap,
 * the next image peeking and a position line.
 *
 * Zoom: with a fine pointer, hovering magnifies the image in its frame from a
 * larger rendition fetched on first hover; Escape dismisses it (WCAG 1.4.13).
 * Clicking or tapping the image, or its visible 44px zoom button (the keyboard
 * and screen reader path), opens the zoom view.
 *
 * A failed image is removed and the layout recomputed; a failed 3D model is
 * removed in the same way. Keyed by product by the caller, so this state
 * resets on another product.
 */
export function ProductMediaGallery({
  images,
  model,
  selectedColor,
  defaultColor,
  title,
  onLeadReady,
}: Props) {
  const t = useTranslation();
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const [modelFailed, setModelFailed] = useState(false);
  const [active, setActive] = useState(0);
  const [zoomIndex, setZoomIndex] = useState<number | null>(null);
  const framesRef = useRef<HTMLDivElement>(null);

  const visibleImages = images.filter((image) => !failed.has(imageKey(image)));
  const usableModel = model && !modelFailed ? model : null;
  const items = mediaSequence(visibleImages, Boolean(usableModel));
  const cells = galleryCells(items);
  const total = items.length;
  const frameKey = items.map((item) => item.key).join('|');

  // Without images the lead model poster or the empty state gate nothing.
  const leadIsImage = items[0]?.kind === 'image';
  useEffect(() => {
    if (!leadIsImage) onLeadReady?.();
  }, [leadIsImage, onLeadReady]);

  // The frame crossing the viewport's centre line (desktop), or the most
  // visible frame of the strip (phone).
  useEffect(() => {
    const root = framesRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;
    const desktop = mediaMatches(MEDIA.desktop);
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActive(Number((entry.target as HTMLElement).dataset.index));
          }
        }
      },
      desktop ? {rootMargin: '-50% 0px -50% 0px'} : {root, threshold: 0.6},
    );
    root
      .querySelectorAll('[data-frame]')
      .forEach((frame) => observer.observe(frame));
    return () => observer.disconnect();
  }, [frameKey]);

  // A new lead image (another variant) brings the phone strip back to its start;
  // only the strip scrolls, never the page.
  const leadKey = items[0]?.key;
  useEffect(() => {
    const strip = framesRef.current;
    if (strip && strip.scrollLeft !== 0) strip.scrollLeft = 0;
  }, [leadKey]);

  const goTo = useCallback((index: number) => {
    const frame = framesRef.current?.querySelector<HTMLElement>(
      `[data-index="${index}"]`,
    );
    if (!frame) return;
    const reduce = mediaMatches(MEDIA.reducedMotion);
    frame.scrollIntoView?.({
      behavior: reduce ? 'auto' : 'smooth',
      block: 'start',
    });
  }, []);

  if (total === 0) {
    return (
      <div className="flex aspect-[4/5] items-center justify-center bg-secondary text-sm text-primary">
        {t('product.noImage')}
      </div>
    );
  }

  const zoomImages = items.flatMap((item) =>
    item.kind === 'image' ? [item.image] : [],
  );
  const openZoom = (item: MediaItem) => {
    if (item.kind === 'image') setZoomIndex(zoomImages.indexOf(item.image));
  };
  const progress = railProgress(active, total);

  return (
    <section aria-label={t('product.gallery')} data-gallery-count={total}>
      <div
        className={
          total > 1 ? 'lg:grid lg:grid-cols-[52px_minmax(0,1fr)] lg:gap-4' : ''
        }
      >
        {total > 1 ? (
          <GalleryRail
            items={items}
            active={active}
            progress={progress}
            onPick={goTo}
          />
        ) : null}

        <div
          ref={framesRef}
          className="-mx-[4vw] flex snap-x snap-proximity gap-2 overflow-x-auto scroll-px-[4vw] px-[4vw] [scrollbar-width:none] lg:mx-0 lg:grid lg:snap-none lg:grid-cols-2 lg:gap-1.5 lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {cells.map((cell, index) => (
            <GalleryFrame
              key={cell.item.key}
              cell={cell}
              index={index}
              total={total}
              single={total === 1}
              title={title}
              model={usableModel}
              selectedColor={selectedColor}
              defaultColor={defaultColor}
              onZoom={() => openZoom(cell.item)}
              onLeadReady={index === 0 ? onLeadReady : undefined}
              onImageError={(image) =>
                setFailed((current) => new Set(current).add(imageKey(image)))
              }
              onModelError={() => setModelFailed(true)}
            />
          ))}
        </div>

        {total > 1 ? (
          <div
            className="mt-3 flex items-center gap-3 lg:hidden"
            aria-hidden="true"
          >
            <span className="text-[11px] tabular-nums tracking-widest text-primary">
              {t('product.galleryPosition', {index: active + 1, total})}
            </span>
            <span className="relative h-px flex-1 bg-line">
              <span
                className="absolute inset-y-0 left-0 bg-ink transition-[width] duration-200 motion-reduce:transition-none"
                style={{width: `${progress * 100}%`}}
              />
            </span>
          </div>
        ) : null}
      </div>

      {zoomIndex !== null ? (
        <Suspense fallback={null}>
          <ProductZoomViewer
            images={zoomImages}
            index={zoomIndex}
            title={title}
            onIndex={setZoomIndex}
            onClose={() => setZoomIndex(null)}
          />
        </Suspense>
      ) : null}
    </section>
  );
}

function GalleryRail({
  items,
  active,
  progress,
  onPick,
}: {
  items: MediaItem[];
  active: number;
  progress: number;
  onPick: (index: number) => void;
}) {
  const t = useTranslation();
  return (
    <nav aria-label={t('product.galleryRail')} className="hidden lg:block">
      <div className="sticky top-[90px] flex gap-2.5">
        <span aria-hidden="true" className="relative w-px self-stretch bg-line">
          <span
            className="absolute inset-x-0 top-0 bg-ink transition-[height] duration-300 ease-out motion-reduce:transition-none"
            style={{height: `${progress * 100}%`}}
          />
        </span>
        <ol className="flex flex-col gap-1.5">
          {items.map((item, index) => (
            <li key={item.key}>
              <button
                type="button"
                onClick={() => onPick(index)}
                aria-label={
                  item.kind === 'model'
                    ? t('product.show3d')
                    : t('product.showImage', {
                        index: index + 1,
                        total: items.length,
                      })
                }
                aria-current={index === active ? 'true' : undefined}
                className={`block size-[44px] overflow-hidden rounded-[3px] bg-secondary transition-opacity ${
                  index === active
                    ? 'opacity-100 ring-1 ring-ink ring-offset-2 ring-offset-cream'
                    : 'opacity-55 hover:opacity-100'
                }`}
              >
                {item.kind === 'image' ? (
                  <img
                    src={cdnImageUrl(item.image.url, RAIL_THUMB * 2, true)}
                    alt=""
                    width={RAIL_THUMB}
                    height={RAIL_THUMB}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                    {...LOW_PRIORITY}
                  />
                ) : (
                  <span className="grid h-full place-items-center text-ink">
                    <Icon name="rotate" size={18} />
                  </span>
                )}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  );
}

function GalleryFrame({
  cell,
  index,
  total,
  single,
  title,
  model,
  selectedColor,
  defaultColor,
  onZoom,
  onLeadReady,
  onImageError,
  onModelError,
}: {
  cell: GalleryCell;
  index: number;
  total: number;
  single: boolean;
  title: string;
  model: Product3dModel | null;
  selectedColor?: string | null;
  defaultColor?: string | null;
  onZoom: () => void;
  onLeadReady?: () => void;
  onImageError: (image: CatalogImage) => void;
  onModelError: () => void;
}) {
  const {item, span, ratio} = cell;
  return (
    <div
      data-frame=""
      data-index={index}
      data-kind={item.kind}
      data-span={span}
      style={{'--frame-ratio': String(ratio)} as React.CSSProperties}
      className={`pdp-frame relative shrink-0 snap-start overflow-hidden bg-secondary aspect-[4/5] lg:w-auto lg:aspect-[var(--frame-ratio)] ${
        single ? 'w-full' : 'w-[86%] sm:w-[62%]'
      } ${span === 2 ? 'lg:col-span-2' : ''}`}
    >
      {item.kind === 'image' ? (
        <ZoomableImage
          image={item.image}
          index={index}
          total={total}
          title={title}
          lead={index === 0}
          sizes={
            span === 2
              ? '(min-width: 1280px) 60vw, (min-width: 1024px) 56vw, (min-width: 640px) 62vw, 86vw'
              : '(min-width: 1280px) 30vw, (min-width: 1024px) 28vw, 86vw'
          }
          onZoom={onZoom}
          onLeadReady={onLeadReady}
          onError={() => {
            onImageError(item.image);
            // A failed lead image must not hold the page behind the skeleton.
            onLeadReady?.();
          }}
        />
      ) : model ? (
        <ModelTile
          model={model}
          title={title}
          selectedColor={selectedColor}
          defaultColor={defaultColor}
          onError={onModelError}
        />
      ) : null}
    </div>
  );
}

function ZoomableImage({
  image,
  index,
  total,
  title,
  lead,
  sizes,
  onZoom,
  onLeadReady,
  onError,
}: {
  image: CatalogImage;
  index: number;
  total: number;
  title: string;
  lead: boolean;
  sizes: string;
  onZoom: () => void;
  onLeadReady?: () => void;
  onError: () => void;
}) {
  const t = useTranslation();
  const [hover, setHover] = useState<{x: number; y: number} | null>(null);
  const [large, setLarge] = useState<'idle' | 'loading' | 'ready'>('idle');
  const [dismissed, setDismissed] = useState(false);
  const frame = useRef<number | null>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const mounted = useRef(true);
  const largeSrc = cdnImageUrl(image.url, 2000);

  const endHover = useCallback(() => {
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = null;
    setHover(null);
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (frame.current) cancelAnimationFrame(frame.current);
    };
  }, []);

  // The lead image gates the page: report once it has decoded and can paint.
  const ready = useCallback(() => {
    const element = imgRef.current;
    if (!onLeadReady || !element) return;
    const decoded = element.decode
      ? element.decode().catch(() => undefined)
      : Promise.resolve();
    void decoded.finally(() => {
      if (mounted.current) onLeadReady();
    });
  }, [onLeadReady]);

  // A cached image can finish before hydration attaches onLoad.
  useEffect(() => {
    if (imgRef.current?.complete) ready();
  }, [ready]);

  // WCAG 1.4.13: the magnified layer can be dismissed without moving the pointer.
  useEffect(() => {
    if (!hover) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDismissed(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [hover]);

  // The browser sends no pointerleave when the pointer goes straight out of
  // the window or another app takes over (Alt+Tab, a screenshot tool), which
  // left the image magnified. While zoomed, any of these ends the hover too.
  const hovering = hover !== null;
  useEffect(() => {
    if (!hovering) return;
    const onPageMove = (event: PointerEvent) => {
      const area = areaRef.current;
      if (area && event.target instanceof Node && !area.contains(event.target)) {
        endHover();
      }
    };
    const onPageOut = (event: MouseEvent) => {
      if (event.relatedTarget === null) endHover();
    };
    const onHidden = () => {
      if (document.visibilityState === 'hidden') endHover();
    };
    document.addEventListener('pointermove', onPageMove);
    document.addEventListener('mouseout', onPageOut);
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('blur', endHover);
    return () => {
      document.removeEventListener('pointermove', onPageMove);
      document.removeEventListener('mouseout', onPageOut);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('blur', endHover);
    };
  }, [hovering, endHover]);

  const canHoverZoom = (event: React.PointerEvent) =>
    event.pointerType === 'mouse' && mediaMatches(MEDIA.finePointer);

  const track = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => setHover({x, y}));
  };

  const zoomShown = hover !== null && !dismissed && large === 'ready';

  return (
    // Pointer and touch: a click or tap anywhere on the image opens the zoom
    // view. Keyboard and screen readers use the zoom button below, so the
    // focus ring stays small and fully visible.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div
      onClick={onZoom}
      onPointerEnter={(event) => {
        if (!canHoverZoom(event)) return;
        setDismissed(false);
        track(event);
        if (large !== 'idle') return;
        // The larger rendition is fetched on the first hover only.
        setLarge('loading');
        const preload = new window.Image();
        preload.decoding = 'async';
        preload.onload = () => mounted.current && setLarge('ready');
        preload.onerror = () => mounted.current && setLarge('idle');
        preload.src = largeSrc;
      }}
      onPointerMove={(event) => {
        if (canHoverZoom(event)) track(event);
      }}
      onPointerLeave={endHover}
      ref={areaRef}
      className="group relative block h-full w-full cursor-zoom-in"
      data-zoom={zoomShown ? 'on' : 'off'}
    >
      <span data-parallax="" className="pdp-parallax block h-full w-full">
        <Image
          ref={imgRef}
          data={image}
          alt={image.altText || title}
          sizes={sizes}
          loading={lead ? 'eager' : 'lazy'}
          className="h-full w-full object-cover"
          onLoad={ready}
          onError={onError}
          {...(lead ? HIGH_PRIORITY : {})}
        />
      </span>
      {zoomShown ? (
        <img
          src={largeSrc}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          style={{
            transform: 'scale(2.2)',
            transformOrigin: `${hover.x}% ${hover.y}%`,
          }}
        />
      ) : null}
      <button
        type="button"
        aria-label={t('product.zoomImage', {index: index + 1, total})}
        aria-haspopup="dialog"
        onClick={(event) => {
          event.stopPropagation();
          onZoom();
        }}
        className="absolute bottom-3 right-3 grid size-[44px] place-items-center rounded-full bg-paper/90 text-ink transition-opacity hover:bg-paper group-hover:opacity-0 focus-visible:opacity-100"
      >
        <Icon name="zoomIn" size={20} />
      </button>
    </div>
  );
}

/**
 * The 3D tile: the model's poster until the shopper asks for it, so the
 * viewer script still loads only on demand. Wheel events scroll the page;
 * touch drag rotates and pinch zooms the model.
 */
function ModelTile({
  model,
  title,
  selectedColor,
  defaultColor,
  onError,
}: {
  model: Product3dModel;
  title: string;
  selectedColor?: string | null;
  defaultColor?: string | null;
  onError: () => void;
}) {
  const t = useTranslation();
  const [on, setOn] = useState(false);
  const unsupportedColor =
    resolveModelColor(selectedColor, defaultColor).kind === 'unsupported';

  return (
    <div className="relative h-full w-full bg-[#f4f4f2]">
      {unsupportedColor ? (
        <p
          role="status"
          className="pointer-events-none absolute inset-x-3 top-3 z-10 rounded-[4px] bg-paper/95 px-3 py-2 text-xs leading-snug text-ink shadow-sm"
        >
          {t('product.modelColorUnsupported')}
        </p>
      ) : null}
      {on ? (
        <>
          <Product3dViewer
            model={model}
            title={title}
            selectedColor={selectedColor}
            defaultColor={defaultColor}
            onError={onError}
            disableWheelZoom
          />
          {unsupportedColor ? null : (
            <p className="pointer-events-none absolute left-3 top-3 text-[11px] uppercase tracking-widest text-primary">
              {t('product.rotate3dHint')}
            </p>
          )}
        </>
      ) : (
        <>
          {model.previewImageUrl ? (
            // A sized poster: the original can be large and, on phones, it
            // peeks into view next to the lead image.
            <img
              src={cdnImageUrl(model.previewImageUrl, 900)}
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
              {...LOW_PRIORITY}
            />
          ) : null}
          <button
            type="button"
            onClick={() => setOn(true)}
            className="absolute bottom-4 left-1/2 flex min-h-[44px] -translate-x-1/2 items-center gap-2 rounded-[4px] bg-paper px-5 text-[11px] font-medium uppercase tracking-widest text-ink hover:bg-white"
          >
            <Icon name="rotate" size={16} />
            {t('product.rotate3d')}
          </button>
        </>
      )}
    </div>
  );
}
