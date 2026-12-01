import {useTranslation} from '~/lib/i18n';
import type {
  CustomizationChoice,
  ProductCustomization as Customization,
} from '~/lib/customization';

type ProductCustomizationProps = {
  customization: Customization;
  value: CustomizationChoice;
  onChange: (value: CustomizationChoice) => void;
};

const choiceClass =
  'inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border border-line has-[:checked]:border-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2';

/**
 * The gem colour choice, shown inside `PersonalizeDialog` above the engraving.
 * A gem with a swatch is a round picture (its name stays the radio's
 * accessible name and is shown next to the legend once picked); a gem
 * without one falls back to its name. Renders nothing when there are no gems.
 */
export function ProductCustomization({
  customization,
  value,
  onChange,
}: ProductCustomizationProps) {
  const t = useTranslation();
  const {gemColors} = customization;

  if (gemColors.length === 0) return null;

  const selected = gemColors.find((color) => color.value === value.gemColor);

  return (
    <fieldset>
      <legend className="text-[11px] uppercase tracking-widest text-ink">
        {t('product.detail.gemColor')}
        {selected ? (
          // Visual echo only: the checked radio already announces the gem, and
          // the group keeps "Gem color" as its accessible name.
          <span aria-hidden="true" className="ml-2 text-primary">
            {selected.label}
          </span>
        ) : null}
      </legend>
      <div className="mt-3 flex flex-wrap gap-2">
        {gemColors.map((color) => (
          <label
            key={color.value}
            title={color.label}
            className={`${choiceClass} ${
              color.swatch
                ? 'size-[44px] p-0.5 has-[:checked]:ring-1 has-[:checked]:ring-ink has-[:checked]:ring-offset-2'
                : 'px-4 text-sm'
            }`}
          >
            <input
              type="radio"
              name="gemColor"
              value={color.value}
              checked={value.gemColor === color.value}
              onChange={() => onChange({...value, gemColor: color.value})}
              className="sr-only"
            />
            {color.swatch ? (
              <>
                <img
                  src={color.swatch.url}
                  alt=""
                  width={40}
                  height={40}
                  loading="lazy"
                  decoding="async"
                  className="size-full rounded-full object-cover"
                />
                <span className="sr-only">{color.label}</span>
              </>
            ) : (
              color.label
            )}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
