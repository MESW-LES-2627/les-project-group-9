import {useEffect, useRef, useState} from 'react';
import {Dialog} from '~/components/shared/Dialog';
import {Icon, type IconName} from '~/components/shared/Icon';
import type {CatalogImage} from '~/lib/jeweliette-catalog';
import {useTranslation} from '~/lib/i18n';
import {cdnImageUrl} from '~/lib/product-page/media';
import {
  ZOOM_MAX,
  ZOOM_MIN,
  ZOOM_STEP,
  clampZoom,
  stepImage,
  zoomKeyAction,
} from '~/lib/product-page/zoom';

type Props = {
  images: CatalogImage[];
  index: number;
  title: string;
  onIndex: (index: number) => void;
  onClose: () => void;
};

/**
 * Zoom view of the product images (US-079): the keyboard and touch equivalent
 * of hover zoom. Built on the shared Dialog (focus trap, Escape, scroll lock,
 * focus returned to the button that opened it). The image sits in a native
 * scroll container, so a zoomed image pans with the arrow keys, a touch drag
 * or the wheel. Keys: + / - zoom, 0 resets, Left/Right change image when not
 * zoomed. Pinch zooms inside the view only; the page's own pinch-zoom is never
 * intercepted.
 */
export function ProductZoomViewer({
  images,
  index,
  title,
  onIndex,
  onClose,
}: Props) {
  const t = useTranslation();
  const [scale, setScale] = useState(ZOOM_MIN);
  const pointers = useRef(new Map<number, {x: number; y: number}>());
  const pinch = useRef<{distance: number; scale: number} | null>(null);
  const image = images[index];

  useEffect(() => setScale(ZOOM_MIN), [index]);

  if (!image) return null;

  const step = (direction: 1 | -1) =>
    onIndex(stepImage(index, direction, images.length));
  const label = t('product.zoomTitle', {
    title,
    index: index + 1,
    total: images.length,
  });

  const distance = () => {
    const [a, b] = [...pointers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  return (
    <Dialog
      open
      title={label}
      onClose={onClose}
      className="flex h-[calc(100dvh-2rem)] max-w-[min(1200px,100%)] flex-col p-4 sm:p-6"
      bodyClassName="mt-3 flex min-h-0 flex-1 flex-col gap-3"
    >
      {/* The scroll container is focusable so the arrow keys pan a zoomed image;
          its key and pointer handlers duplicate the buttons below. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <div
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        role="group"
        aria-label={label}
        data-zoom-view=""
        onKeyDown={(event) => {
          const action = zoomKeyAction(event.key, scale);
          if (!action) return;
          event.preventDefault();
          if (action.type === 'zoom') setScale(action.scale);
          else step(action.direction);
        }}
        onDoubleClick={() =>
          setScale(scale === ZOOM_MIN ? ZOOM_MIN + 2 * ZOOM_STEP : ZOOM_MIN)
        }
        onPointerDown={(event) => {
          pointers.current.set(event.pointerId, {
            x: event.clientX,
            y: event.clientY,
          });
          if (pointers.current.size === 2)
            pinch.current = {distance: distance(), scale};
        }}
        onPointerMove={(event) => {
          if (!pointers.current.has(event.pointerId)) return;
          pointers.current.set(event.pointerId, {
            x: event.clientX,
            y: event.clientY,
          });
          if (pinch.current && pointers.current.size === 2) {
            setScale(
              clampZoom(
                (pinch.current.scale * distance()) / pinch.current.distance,
              ),
            );
          }
        }}
        onPointerUp={(event) => {
          pointers.current.delete(event.pointerId);
          if (pointers.current.size < 2) pinch.current = null;
        }}
        onPointerCancel={(event) => pointers.current.delete(event.pointerId)}
        className="relative min-h-0 flex-1 overflow-auto bg-paper [touch-action:pan-x_pan-y] focus-visible:outline-offset-[-3px]"
      >
        <img
          src={cdnImageUrl(image.url, 2400)}
          alt={image.altText || title}
          draggable={false}
          className={
            scale === ZOOM_MIN
              ? 'h-full w-full object-contain'
              : 'm-auto block max-w-none'
          }
          style={scale === ZOOM_MIN ? undefined : {width: `${scale * 100}%`}}
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <ViewerButton
            label={t('product.previousImage')}
            icon="chevronLeft"
            disabled={images.length < 2}
            onClick={() => step(-1)}
          />
          <span
            className="min-w-[4.5rem] text-center text-xs tabular-nums text-primary"
            aria-hidden="true"
          >
            {t('product.galleryPosition', {
              index: index + 1,
              total: images.length,
            })}
          </span>
          <ViewerButton
            label={t('product.nextImage')}
            icon="chevronRight"
            disabled={images.length < 2}
            onClick={() => step(1)}
          />
        </div>
        <div className="flex items-center gap-1">
          <ViewerButton
            label={t('product.zoomOut')}
            icon="zoomOut"
            disabled={scale <= ZOOM_MIN}
            onClick={() => setScale(clampZoom(scale - ZOOM_STEP))}
          />
          <output className="min-w-[3.5rem] text-center text-xs tabular-nums text-primary">
            {t('product.zoomLevel', {percent: Math.round(scale * 100)})}
          </output>
          <ViewerButton
            label={t('product.zoomIn')}
            icon="zoomIn"
            disabled={scale >= ZOOM_MAX}
            onClick={() => setScale(clampZoom(scale + ZOOM_STEP))}
          />
        </div>
      </div>
    </Dialog>
  );
}

function ViewerButton({
  label,
  icon,
  disabled,
  onClick,
}: {
  label: string;
  icon: IconName;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-[44px] place-items-center rounded-[4px] text-ink hover:bg-paper disabled:opacity-30"
    >
      <Icon name={icon} size={20} />
    </button>
  );
}
