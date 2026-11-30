import type {MappedProductOptions} from '@shopify/hydrogen';
import {Dialog} from '~/components/shared/Dialog';
import {Icon} from '~/components/shared/Icon';
import {formatMoney, useLocale, useTranslation} from '~/lib/i18n';
import {
  customizationPreviewImage,
  normalizeEngraving,
  type CustomizationChoice,
  type EngravingError,
  type ProductCustomization as Customization,
} from '~/lib/customization';
import type {PreviewImage} from '~/lib/customization-preview';
import type {MoneyAmount, PersonalizationGroup} from '~/lib/personalization';
import {EngravingEditor} from './EngravingEditor';
import {PersonalizationPreview} from './PersonalizationPreview';
import {PersonalizationSection} from './PersonalizationSection';
import {PriceDelta} from './PriceDelta';
import {ProductCustomization} from './ProductCustomization';
import {ProductOptionPicker} from './ProductOptionPicker';

type PersonalizeDialogProps = {
  open: boolean;
  onClose: () => void;
  customization: Customization;
  value: CustomizationChoice;
  onChange: (value: CustomizationChoice) => void;
  /** Computed by ProductForm, which owns the choice. */
  engravingError: EngravingError | null;
  /** True when the choice adds something to the piece (a gem colour or an engraving). */
  hasChoice: boolean;
  /** Price of the personalized piece, shown on the add button; null hides it. */
  price: MoneyAmount | null;
  /** The personalization charge (US-028), shown as its own row; null when free. */
  addonPrice?: MoneyAmount | null;
  /** Photo used when neither the gem nor the product has a preview image. */
  fallbackImage?: PreviewImage | null;
  /** The selected variant's colour (e.g. "Silver"), to pick its blank photo. */
  variantColor?: string | null;
  /**
   * The product's colour variant option (e.g. Gold / Silver), offered in the
   * dialog too; picking a value switches the variant like the page swatches.
   */
  colorOption?: MappedProductOptions | null;
  productTitle: string;
  /** False while the piece cannot be added (sold out, profile loading, busy). */
  canAdd: boolean;
  adding: boolean;
  onAdd: () => void;
};

/**
 * Modal that holds the gem colour and engraving choices and adds the
 * personalized piece to the bag. The plain "Add to bag" button on the page
 * sends no customization.
 */
export function PersonalizeDialog({
  open,
  onClose,
  customization,
  value,
  onChange,
  engravingError,
  hasChoice,
  price,
  addonPrice = null,
  fallbackImage = null,
  variantColor = null,
  colorOption = null,
  productTitle,
  canAdd,
  adding,
  onAdd,
}: PersonalizeDialogProps) {
  const t = useTranslation();
  const {tag} = useLocale();
  const {engravingMaxLength} = customization;
  const normalized = normalizeEngraving(value.engraving);
  const previewImage = customizationPreviewImage(
    customization,
    value.gemColor,
    fallbackImage,
    variantColor,
  );
  const gem = customization.gemColors.find(
    (color) => color.value === value.gemColor,
  );
  const previewAlt = gem
    ? t('product.customize.previewAltWithGem', {
        title: productTitle,
        gem: gem.label,
      })
    : t('product.customize.previewAlt', {title: productTitle});

  const groups: PersonalizationGroup[] =
    engravingMaxLength !== null
      ? [
          {
            kind: 'engraving',
            id: 'engraving',
            label: t('product.customize.engraving'),
            optional: true,
            summary: normalized
              ? t('product.customize.engravingSummary', {text: normalized})
              : '',
            errorSummary: engravingError
              ? t('product.customize.engravingCheck')
              : null,
            priceDelta: null,
            error: engravingError,
            maxLength: engravingMaxLength,
            value: value.engraving,
          },
        ]
      : [];

  const label = adding
    ? t('product.adding')
    : price
      ? t('product.customize.addPersonalizedWithPrice', {
          price: formatMoney(price, tag),
        })
      : t('product.customize.addPersonalized');

  // From `tablet` up, with a photo, the panel becomes two columns: the photo on
  // the left spanning every row, and the Dialog's title, the choices and the
  // footer button auto-placed in the right column. `tablet:contents` lets the
  // photo and the choices take part in the panel grid as separate cells.
  const twoColumns = previewImage !== null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('product.customize.sectionTitle')}
      className={
        twoColumns
          ? 'max-w-lg p-6 pr-14 tablet:grid tablet:max-w-4xl tablet:grid-cols-2 tablet:grid-rows-[auto_1fr_auto] tablet:gap-x-10 tablet:p-8 tablet:pr-14'
          : 'max-w-lg p-6 pr-14'
      }
      bodyClassName={
        twoColumns ? 'mt-6 space-y-6 tablet:contents' : 'mt-6 space-y-6'
      }
      footer={
        <button
          type="button"
          onClick={onAdd}
          disabled={!canAdd || !hasChoice || engravingError !== null}
          className="flex min-h-[48px] w-full items-center justify-between gap-4 bg-primary px-6 text-xs font-medium uppercase tracking-widest text-white transition-colors hover:bg-bark disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span>{label}</span>
          <Icon name="arrow" size={18} className="shrink-0" />
        </button>
      }
    >
      <button
        type="button"
        onClick={onClose}
        aria-label={t('common.closeDialog')}
        className="absolute right-2 top-2 flex min-h-[44px] min-w-[44px] items-center justify-center text-primary hover:text-ink"
      >
        <Icon name="close" size={18} />
      </button>
      {previewImage ? (
        <div
          data-personalize-photo
          className="tablet:col-start-1 tablet:row-span-3 tablet:row-start-1 tablet:self-center"
        >
          <PersonalizationPreview
            image={previewImage}
            fallbackAlt={previewAlt}
            engraving={engravingError === null ? normalized : ''}
            area={customization.engravingArea}
            className="tablet:max-w-none"
          />
        </div>
      ) : null}
      <div
        data-personalize-choices
        className="space-y-6 tablet:mt-6 tablet:self-start"
      >
        {colorOption ? <ProductOptionPicker option={colorOption} /> : null}
        <ProductCustomization
          customization={customization}
          value={value}
          onChange={onChange}
        />
        <PersonalizationSection
          groups={groups}
          renderEditor={(group) => (
            <EngravingEditor
              label={group.label}
              maxLength={group.maxLength}
              value={group.value}
              error={group.error}
              onChange={(engraving) => onChange({...value, engraving})}
            />
          )}
        />
        {addonPrice ? (
          <div
            data-personalization-charge
            className="flex items-baseline justify-between gap-4 border-t border-line pt-3 text-xs"
          >
            <span className="uppercase tracking-widest text-primary">
              {t('product.customize.addonLabel')}
            </span>
            <PriceDelta price={addonPrice} className="text-ink" />
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
