import {useEffect, useId, useRef, useState, type ReactNode} from 'react';
import {useNavigate} from 'react-router';
import type {MappedProductOptions} from '@shopify/hydrogen';
import {useTranslation} from '~/lib/i18n';
import {Icon} from '~/components/shared/Icon';
import {ProductOptionPicker} from '~/components/product/ProductOptionPicker';
import {cdnImageUrl} from '~/lib/product-page/media';
import {
  metalTone,
  optionKind,
  type OptionKind,
} from '~/lib/product-page/option-kind';
import {
  materialThumb,
  type ThumbVariant,
} from '~/lib/product-page/material-thumb';
import {MEDIA, mediaMatches} from '~/lib/media-query';
import {withReviewParams} from '~/lib/ratings/review-listing';

type Value = MappedProductOptions['optionValues'][number];
type Selected = ReadonlyArray<{name: string; value: string}>;

type Props = {
  option: MappedProductOptions;
  /** The selected variant's options (for the material thumbnails). */
  selectedOptions?: Selected;
  /** Every variant the page loaded (for the material thumbnails). */
  knownVariants?: ReadonlyArray<ThumbVariant>;
  /** Small single-row version for the desktop compact purchase bar. */
  compact?: boolean;
  /** Extra content after the values, such as the ring size helper. */
  children?: ReactNode;
};

/** React 18 does not know `fetchPriority`; the lowercase attribute is passed through. */
const LOW_PRIORITY = {fetchpriority: 'low'} as Record<string, string>;

const FOCUS =
  'peer-focus-visible:outline peer-focus-visible:outline-1 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary';

/**
 * One product option as a native radio group (US-079): a fieldset with a
 * legend showing the selected value, one tab stop, arrow keys moving through
 * the values. The selector depends on the option kind
 * (lib/product-page/option-kind): material miniatures, colour swatches, a
 * horizontally scrolling size row, or text pills.
 *
 * Picking a value navigates to that variant in place (URL with replace, no
 * scroll reset), so the page keeps one variant state, shared with the
 * Personalize dialog. As on ProductOptionPicker, a sold-out value stays
 * selectable (Add to bag then reads Sold out) and only a combination that
 * does not exist is disabled. Combined listings, which link to other
 * products, keep ProductOptionPicker.
 */
export function ProductOptionSelector({
  option,
  selectedOptions = [],
  knownVariants = [],
  compact = false,
  children,
}: Props) {
  const navigate = useNavigate();
  const t = useTranslation();
  const groupId = useId();
  const values = option.optionValues;

  if (values.some((value) => value.isDifferentProduct)) {
    return (
      <ProductOptionPicker option={option}>{children}</ProductOptionPicker>
    );
  }

  const kind = optionKind(
    option.name,
    values.map((value) => value.name),
  );
  const selected = values.find((value) => value.selected);
  const choose = (value: Value) => {
    if (value.selected) return;
    const query = withReviewParams(
      value.variantUriQuery,
      new URLSearchParams(window.location.search),
    );
    void navigate(`?${query}`, {
      replace: true,
      preventScrollReset: true,
    });
  };
  const group = `${groupId}-${option.name}`;

  return (
    <fieldset data-option-kind={kind} className="min-w-0">
      <legend
        className={`flex items-baseline gap-2 text-[11px] uppercase tracking-widest text-primary ${
          compact ? 'sr-only' : 'mb-2.5'
        }`}
      >
        {kind === 'material' ? t('product.material') : option.name}
        {selected ? (
          <span className="text-sm normal-case tracking-normal text-ink">
            {selected.name}
          </span>
        ) : null}
      </legend>
      {kind === 'size' ? (
        <SizeRow values={values} group={group} onChoose={choose} />
      ) : (
        <div
          className={`flex flex-wrap ${compact ? 'gap-1.5' : kind === 'material' ? 'gap-3' : 'gap-2'}`}
        >
          {values.map((value) =>
            kind === 'material' ? (
              <MaterialValue
                key={value.name}
                optionName={option.name}
                value={value}
                group={group}
                compact={compact}
                selectedOptions={selectedOptions}
                knownVariants={knownVariants}
                onChoose={choose}
              />
            ) : (
              <SwatchOrPill
                key={value.name}
                kind={kind}
                value={value}
                group={group}
                compact={compact}
                onChoose={choose}
              />
            ),
          )}
        </div>
      )}
      {children}
    </fieldset>
  );
}

/** True when the value exists in some variant but none of them can be bought. */
const isSoldOut = (value: Value) => value.exists && !value.available;

/**
 * The native radio of one value. A sold-out value is named "{name} (sold out)"
 * (the visible name stays part of it, WCAG 2.5.3); otherwise the label text
 * names it.
 */
function Radio({
  value,
  group,
  onChoose,
  name,
}: {
  value: Value;
  group: string;
  onChoose: (value: Value) => void;
  /** Explicit name, for a value without visible text (a colour swatch). */
  name?: string;
}) {
  const t = useTranslation();
  const label = isSoldOut(value)
    ? t('product.optionSoldOut', {name: value.name})
    : name;
  return (
    <input
      type="radio"
      name={group}
      value={value.name}
      className="peer sr-only"
      checked={value.selected}
      disabled={!value.exists}
      onChange={() => onChoose(value)}
      aria-label={label}
    />
  );
}

/**
 * A material value: a miniature of the piece in that material, decorative
 * (empty alt), with the text label always visible under it (beside it in the
 * compact bar). Without any image, a metal-tone dot stands in.
 */
function MaterialValue({
  optionName,
  value,
  group,
  compact,
  selectedOptions,
  knownVariants,
  onChoose,
}: {
  optionName: string;
  value: Value;
  group: string;
  compact: boolean;
  selectedOptions: Selected;
  knownVariants: ReadonlyArray<ThumbVariant>;
  onChoose: (value: Value) => void;
}) {
  const soldOut = isSoldOut(value);
  const thumb = materialThumb({
    optionName,
    value,
    selected: selectedOptions,
    knownVariants,
  });
  const size = compact ? 32 : 56;
  const tone = value.swatch?.color ?? metalTone(value.name) ?? '#d9d4d2';

  const visual =
    thumb.kind === 'image' ? (
      <img
        src={cdnImageUrl(thumb.url, size * 2, true)}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        data-thumb-source={thumb.source}
        className={`block rounded-[3px] bg-paper object-cover ${soldOut ? 'opacity-45' : ''}`}
        style={{width: size, height: size}}
        {...LOW_PRIORITY}
      />
    ) : (
      <span
        aria-hidden="true"
        data-thumb-source="dot"
        className="grid place-items-center rounded-[3px] bg-paper"
        style={{width: size, height: size}}
      >
        <span
          className={`rounded-full ring-1 ring-ink/15 ${soldOut ? 'opacity-45' : ''}`}
          style={{
            backgroundColor: tone,
            width: size * 0.45,
            height: size * 0.45,
          }}
        />
      </span>
    );

  const strike = soldOut ? (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-1/2 h-px w-[120%] -translate-x-1/2 -translate-y-1/2 -rotate-45 bg-ink/45"
    />
  ) : null;

  const label = (
    <span
      className={
        soldOut ? 'text-primary line-through decoration-primary/60' : 'text-ink'
      }
    >
      {value.name}
    </span>
  );

  const border = value.selected
    ? 'border-ink'
    : 'border-line group-hover:border-bark';

  if (compact) {
    return (
      <label
        className="group relative flex min-h-[44px] cursor-pointer items-center"
        data-material-value={value.name}
      >
        <Radio value={value} group={group} onChoose={onChoose} />
        <span
          className={`flex items-center gap-2 rounded-[6px] border py-[3px] pl-[3px] pr-3 text-sm transition-colors ${FOCUS} ${border}`}
        >
          <span className="relative overflow-hidden rounded-[3px]">
            {visual}
            {strike}
          </span>
          {label}
        </span>
      </label>
    );
  }

  return (
    <label
      className="group relative flex w-[66px] cursor-pointer flex-col items-center gap-1.5 text-xs"
      data-material-value={value.name}
    >
      <Radio value={value} group={group} onChoose={onChoose} />
      <span
        className={`relative block overflow-hidden rounded-[6px] border p-[3px] transition-colors ${FOCUS} ${border}`}
      >
        {visual}
        {strike}
      </span>
      {label}
    </label>
  );
}

/** A genuine colour (round swatch, 44px target, name in the legend) or a text pill. */
function SwatchOrPill({
  kind,
  value,
  group,
  compact,
  onChoose,
}: {
  kind: OptionKind;
  value: Value;
  group: string;
  compact: boolean;
  onChoose: (value: Value) => void;
}) {
  const t = useTranslation();
  const soldOut = isSoldOut(value);

  if (kind === 'colour') {
    const name = soldOut
      ? t('product.optionSoldOut', {name: value.name})
      : value.name;
    const image = value.swatch?.image?.previewImage?.url;
    return (
      <label
        className="relative grid size-[44px] cursor-pointer place-items-center"
        title={name}
      >
        <Radio
          value={value}
          group={group}
          onChoose={onChoose}
          name={value.name}
        />
        <span
          aria-hidden="true"
          data-swatch=""
          className={`size-8 rounded-full bg-cover bg-center ring-1 ring-offset-2 ring-offset-cream transition-shadow ${FOCUS} ${
            value.selected ? 'ring-ink' : 'ring-line'
          } ${soldOut ? 'opacity-40' : ''}`}
          style={{
            backgroundColor: value.swatch?.color ?? '#e7dcd9',
            backgroundImage: image ? `url(${image})` : undefined,
          }}
        />
        {soldOut ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-px w-9 -rotate-45 bg-ink/60"
          />
        ) : null}
      </label>
    );
  }

  return (
    <label className="relative cursor-pointer">
      <Radio value={value} group={group} onChoose={onChoose} />
      <span
        className={`flex min-h-[44px] items-center rounded-[4px] border text-sm transition-colors ${FOCUS} ${
          compact ? 'px-3' : 'px-4'
        } ${value.selected ? 'border-ink bg-paper text-ink' : 'border-line text-bark hover:border-bark'} ${
          soldOut ? 'text-primary line-through decoration-primary/60' : ''
        }`}
      >
        {value.name}
      </span>
    </label>
  );
}

/**
 * Sizes in one horizontally scrolling row (native scrolling). Edge fades and
 * back/forward buttons appear only when there is more to see; the selected
 * size is scrolled into view inside the row, never the page. Sold-out sizes
 * are muted and struck through but stay selectable, as before.
 */
function SizeRow({
  values,
  group,
  onChoose,
}: {
  values: Value[];
  group: string;
  onChoose: (value: Value) => void;
}) {
  const t = useTranslation();
  const rowId = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({start: false, end: false});
  const selectedName = values.find((value) => value.selected)?.name;

  const measure = () => {
    const element = scroller.current;
    if (!element) return;
    setEdges({
      start: element.scrollLeft > 2,
      end: element.scrollLeft + element.clientWidth < element.scrollWidth - 2,
    });
  };

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const chosen = element.querySelector<HTMLElement>('[data-selected="true"]');
    if (chosen) {
      element.scrollLeft =
        chosen.offsetLeft - (element.clientWidth - chosen.offsetWidth) / 2;
    }
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [selectedName]);

  const page = (direction: 1 | -1) => {
    const element = scroller.current;
    if (!element) return;
    element.scrollBy?.({
      left: direction * element.clientWidth * 0.8,
      behavior: mediaMatches(MEDIA.reducedMotion) ? 'auto' : 'smooth',
    });
  };

  const fade =
    edges.start && edges.end
      ? '[mask-image:linear-gradient(to_right,transparent,#000_40px,#000_calc(100%-40px),transparent)]'
      : edges.end
        ? '[mask-image:linear-gradient(to_right,#000_calc(100%-40px),transparent)]'
        : edges.start
          ? '[mask-image:linear-gradient(to_right,transparent,#000_40px)]'
          : '';
  const arrows = edges.start || edges.end;

  return (
    <div className="flex items-center gap-1">
      {arrows ? (
        <button
          type="button"
          aria-label={t('product.sizesBack')}
          aria-controls={rowId}
          disabled={!edges.start}
          onClick={() => page(-1)}
          className="grid size-[44px] shrink-0 place-items-center text-ink disabled:opacity-25"
        >
          <Icon name="chevronLeft" size={18} />
        </button>
      ) : null}
      <div
        id={rowId}
        ref={scroller}
        onScroll={measure}
        className={`flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-1 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${fade}`}
      >
        {values.map((value) => {
          const soldOut = isSoldOut(value);
          return (
            <label
              key={value.name}
              data-selected={value.selected}
              // relative keeps the visually hidden radio inside the row; without
              // it the radios of far sizes would widen the page.
              className={`relative shrink-0 ${value.exists ? 'cursor-pointer' : 'cursor-not-allowed'}`}
            >
              <Radio value={value} group={group} onChoose={onChoose} />
              <span
                className={`flex min-h-[44px] min-w-[48px] items-center justify-center rounded-[4px] border px-3 text-sm tabular-nums transition-colors ${FOCUS} ${
                  value.selected
                    ? soldOut
                      ? 'border-ink text-primary line-through decoration-primary/60'
                      : 'border-ink bg-ink text-paper'
                    : soldOut
                      ? 'border-line/70 text-primary line-through decoration-primary/60 hover:border-bark'
                      : 'border-line text-ink hover:border-bark'
                }`}
              >
                {value.name}
              </span>
            </label>
          );
        })}
      </div>
      {arrows ? (
        <button
          type="button"
          aria-label={t('product.sizesForward')}
          aria-controls={rowId}
          disabled={!edges.end}
          onClick={() => page(1)}
          className="grid size-[44px] shrink-0 place-items-center text-ink disabled:opacity-25"
        >
          <Icon name="chevronRight" size={18} />
        </button>
      ) : null}
    </div>
  );
}
