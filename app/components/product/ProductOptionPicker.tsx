import type {ReactNode} from 'react';
import {Link, useNavigate} from 'react-router';
import type {MappedProductOptions} from '@shopify/hydrogen';
import {useTranslation} from '~/lib/i18n';
import {isColorOption} from '~/lib/options';
import {withReviewParams} from '~/lib/ratings/review-listing';

type ProductOptionPickerProps = {
  option: MappedProductOptions;
  /** Extra content after the values, e.g. the ring size helper. */
  children?: ReactNode;
};

/**
 * One product option (swatches or text buttons). Colour options, and any value
 * with a Shopify swatch (e.g. a gem option), render as round swatches. Picking a value
 * navigates to that variant in place, so the product page and the
 * Personalize dialog share the same variant selection.
 */
export function ProductOptionPicker({option, children}: ProductOptionPickerProps) {
  const navigate = useNavigate();
  const t = useTranslation();
  const isColor = isColorOption(option.name);
  const selectedValue = option.optionValues.find((v) => v.selected)?.name;

  return (
    <fieldset>
      <legend className="mb-3 text-[11px] uppercase tracking-widest text-primary">
        {option.name}
        {selectedValue ? (
          <span className="ml-2 text-ink">{selectedValue}</span>
        ) : null}
      </legend>

      <div className="flex flex-wrap gap-2">
        {option.optionValues.map((value) => {
          const {
            name,
            handle,
            variantUriQuery,
            selected,
            available,
            exists,
            isDifferentProduct,
            swatch,
          } = value;

          const swatchColor = swatch?.color ?? undefined;
          const swatchImage = swatch?.image?.previewImage?.url;
          const isSwatch = isColor || Boolean(swatchColor || swatchImage);

          const classes = isSwatch
            ? `h-8 w-8 rounded-full border bg-cover bg-center ${
                selected
                  ? 'ring-1 ring-ink ring-offset-2 border-ink'
                  : 'border-line'
              } ${available ? '' : 'opacity-40'}`
            : `min-h-10 min-w-12 border px-4 text-xs uppercase tracking-wider transition-colors ${
                selected
                  ? 'border-ink bg-ink text-white'
                  : 'border-line bg-paper hover:border-bark'
              } ${available ? '' : 'text-ink/40 line-through'}`;

          const style = isSwatch
            ? {
                backgroundColor: swatchColor,
                backgroundImage: swatchImage ? `url(${swatchImage})` : undefined,
              }
            : undefined;

          if (isDifferentProduct) {
            return (
              <Link
                key={option.name + name}
                to={`/products/${handle}?${variantUriQuery}`}
                prefetch="intent"
                preventScrollReset
                replace
                aria-label={name}
                title={name}
                className={classes}
                style={style}
              >
                {isSwatch ? null : name}
              </Link>
            );
          }

          return (
            <button
              key={option.name + name}
              type="button"
              disabled={!exists}
              aria-label={name}
              aria-pressed={selected}
              title={available ? name : t('product.optionSoldOut', {name})}
              className={`${classes} disabled:cursor-not-allowed disabled:opacity-30`}
              style={style}
              onClick={() => {
                if (!selected) {
                  const query = withReviewParams(
                    variantUriQuery,
                    new URLSearchParams(window.location.search),
                  );
                  void navigate(`?${query}`, {
                    replace: true,
                    preventScrollReset: true,
                  });
                }
              }}
            >
              {isSwatch ? null : name}
            </button>
          );
        })}
      </div>

      {children}
    </fieldset>
  );
}
