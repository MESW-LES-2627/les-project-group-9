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

/**
 * The gem colour choice, shown inside `PersonalizeDialog` above the engraving.
 * Renders nothing when the product has no gem colours.
 */
export function ProductCustomization({
  customization,
  value,
  onChange,
}: ProductCustomizationProps) {
  const t = useTranslation();
  const {gemColors} = customization;

  if (gemColors.length === 0) return null;

  return (
    <fieldset>
      <legend className="text-[11px] uppercase tracking-widest text-ink">
        {t('product.detail.gemColor')}
      </legend>
      <div className="mt-3 flex flex-wrap gap-2">
        {gemColors.map((color) => (
          <label
            key={color.value}
            className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center rounded-full border border-line px-4 text-sm has-[:checked]:border-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"
          >
            <input
              type="radio"
              name="gemColor"
              value={color.value}
              checked={value.gemColor === color.value}
              onChange={() => onChange({...value, gemColor: color.value})}
              className="sr-only"
            />
            {color.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
