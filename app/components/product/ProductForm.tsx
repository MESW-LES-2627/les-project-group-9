import {useRef, useState} from 'react';
import {useFetcher} from 'react-router';
import {
  type MappedProductOptions,
  type OptimisticCartLineInput,
  CartForm,
} from '@shopify/hydrogen';
import type {ProductFragment} from 'storefrontapi.generated';
import {useAside} from '~/components/layout/Aside';
import {useTranslation} from '~/lib/i18n';
import {AddToBagGuard} from '~/components/product/AddToBagGuard';
import {PurchaseBar} from '~/components/product/PurchaseBar';
import {RAIL_PINNED_MEDIA} from '~/components/product/product-page-layout';
import {usePurchaseBar} from '~/lib/use-purchase-bar';
import {RingSizeHelp} from '~/components/product/RingSizeHelp';
import {ProductOptionPicker} from '~/components/product/ProductOptionPicker';
import {PersonalizeDialog} from '~/components/product/PersonalizeDialog';
import {toPreviewImage} from '~/lib/customization-preview';
import {
  personalizationColorOption,
  isSizeOption,
  isVisibleProductOption,
  selectedColorValue,
} from '~/lib/options';
import {
  customizationAttributes,
  initialCustomizationChoice,
  validateEngraving,
  type CartAttribute,
  type ProductCustomization as Customization,
} from '~/lib/customization';
import {personalizedPiecePrice} from '~/lib/personalization';

type SelectedVariant = ProductFragment['selectedOrFirstAvailableVariant'];

/** Fetcher behind the hidden form that adds the personalized piece. */
const PERSONALIZED_FETCHER_KEY = 'personalized-add-to-bag';

function cartLines(
  selectedVariant: SelectedVariant,
  attributes: CartAttribute[],
): OptimisticCartLineInput[] {
  if (!selectedVariant) return [];
  return [
    {
      merchandiseId: selectedVariant.id,
      quantity: 1,
      selectedVariant,
      ...(attributes.length ? {attributes} : {}),
    },
  ];
}

/** The bar's second line: the variant name (unless it is the default one) and sold out. */
function variantDetail(
  variant: SelectedVariant,
  available: boolean,
  soldOut: string,
): string | null {
  const name = variant?.title && variant.title !== 'Default Title' ? variant.title : null;
  const parts = [name, available ? null : soldOut].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}

type Props = {
  productOptions: MappedProductOptions[];
  selectedVariant: SelectedVariant;
  allergens?: {value: string} | null;
  /** True for products in the "Rings" category. Enables the ring size helper. */
  isRing?: boolean;
  /** Options the admin allowed; `null` hides the customization panel. */
  customization?: Customization | null;
  /**
   * Story layout (US-079): adds the phone purchase bar, a second submit button
   * of the same Add to bag form shown once the main button has scrolled away.
   */
  purchaseBar?: boolean;
};

export function ProductForm({
  productOptions,
  selectedVariant,
  allergens,
  isRing = false,
  customization = null,
  purchaseBar = false,
}: Props) {
  const {open} = useAside();
  const t = useTranslation();
  const [choice, setChoice] = useState(() =>
    initialCustomizationChoice(customization),
  );
  const engravingMaxLength = customization?.engravingMaxLength ?? null;
  const engravingError =
    engravingMaxLength !== null
      ? validateEngraving(engravingMaxLength, choice.engraving)
      : null;

  const [personalizeOpen, setPersonalizeOpen] = useState(false);
  const personalizedSubmitRef = useRef<HTMLButtonElement>(null);
  const personalizedFetcher = useFetcher({key: PERSONALIZED_FETCHER_KEY});
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const barVisible = usePurchaseBar({
    enabled: purchaseBar,
    target: addButtonRef,
    bar: barRef,
    inactiveMedia: RAIL_PINNED_MEDIA,
  });

  // "Add to bag" sends the plain piece; gem colour and engraving come from the dialog.
  const lines = cartLines(selectedVariant, []);
  const personalizedAttributes = customizationAttributes(customization, choice);
  const personalizedLines = cartLines(selectedVariant, personalizedAttributes);

  const addPersonalized = () => {
    // Close first so an allergen warning never opens on top of this dialog.
    setPersonalizeOpen(false);
    personalizedSubmitRef.current?.click();
  };

  return (
    <div className="space-y-6">
      {productOptions
        .filter((option) =>
          isVisibleProductOption(option.name, option.optionValues.length),
        )
        .map((option) => (
          <ProductOptionPicker key={option.name} option={option}>
            {isRing && isSizeOption(option.name) ? <RingSizeHelp /> : null}
          </ProductOptionPicker>
        ))}

      {/* Add to bag and Personalize share one row, half the width each. */}
      <div
        data-product-actions
        className={`grid gap-3 ${customization ? 'grid-cols-2' : 'grid-cols-1'}`}
      >
        <div className="min-w-0">
          <CartForm
            route="/cart"
            action={CartForm.ACTIONS.LinesAdd}
            inputs={{lines}}
          >
            {(fetcher) => (
              <>
                <input
                  name="analytics"
                  type="hidden"
                  value={JSON.stringify({})}
                />
                <AddToBagGuard
                  allergens={allergens}
                  onProceed={() => open('cart')}
                >
                  {({onClick, loading}) => {
                    const available = Boolean(selectedVariant?.availableForSale);
                    const disabled =
                      !selectedVariant ||
                      !available ||
                      fetcher.state !== 'idle' ||
                      loading;
                    const label = !available
                      ? t('product.soldOut')
                      : fetcher.state !== 'idle'
                        ? t('product.adding')
                        : t('product.addToBag');
                    const buttonClass =
                      'flex min-h-[48px] w-full items-center justify-center bg-primary px-3 text-center text-xs font-medium uppercase tracking-widest text-white transition-colors hover:bg-bark disabled:cursor-not-allowed disabled:opacity-50';
                    return (
                      <>
                        <button
                          ref={addButtonRef}
                          type="submit"
                          disabled={disabled}
                          onClick={onClick}
                          className={buttonClass}
                        >
                          {label}
                        </button>
                        {purchaseBar ? (
                          <PurchaseBar
                            visible={barVisible}
                            barRef={barRef}
                            price={selectedVariant?.price}
                            detail={variantDetail(selectedVariant, available, t('product.soldOut'))}
                          >
                            <button
                              type="submit"
                              disabled={disabled}
                              onClick={onClick}
                              className={buttonClass}
                            >
                              {label}
                            </button>
                          </PurchaseBar>
                        ) : null}
                      </>
                    );
                  }}
                </AddToBagGuard>
              </>
            )}
          </CartForm>
        </div>

        {customization ? (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setPersonalizeOpen(true)}
            className="flex min-h-[48px] min-w-0 items-center justify-center border border-ink px-3 text-center text-xs font-medium uppercase tracking-widest text-ink transition-colors hover:bg-ink hover:text-white"
          >
            {t('product.customize.sectionTitle')}
          </button>
        ) : null}
      </div>

      {customization ? (
        <>
          <CartForm
            route="/cart"
            action={CartForm.ACTIONS.LinesAdd}
            inputs={{lines: personalizedLines}}
            fetcherKey={PERSONALIZED_FETCHER_KEY}
          >
            <input name="analytics" type="hidden" value={JSON.stringify({})} />
            <AddToBagGuard allergens={allergens} onProceed={() => open('cart')}>
              {({onClick, loading}) => (
                <>
                  {/* Submitted by the dialog's button, which renders in a portal outside this form. */}
                  <button
                    ref={personalizedSubmitRef}
                    type="submit"
                    hidden
                    aria-hidden
                    tabIndex={-1}
                    onClick={onClick}
                  />
                  <PersonalizeDialog
                    open={personalizeOpen}
                    onClose={() => setPersonalizeOpen(false)}
                    customization={customization}
                    value={choice}
                    onChange={setChoice}
                    engravingError={engravingError}
                    hasChoice={personalizedAttributes.length > 0}
                    price={personalizedPiecePrice(
                      selectedVariant?.price,
                      customization.addon?.price,
                    )}
                    addonPrice={customization.addon?.price ?? null}
                    fallbackImage={toPreviewImage(selectedVariant?.image)}
                    variantColor={selectedColorValue(
                      selectedVariant?.selectedOptions,
                    )}
                    colorOption={personalizationColorOption(productOptions)}
                    productTitle={selectedVariant?.product?.title ?? ''}
                    canAdd={
                      Boolean(selectedVariant?.availableForSale) &&
                      (customization.addon?.availableForSale ?? true) &&
                      personalizedFetcher.state === 'idle' &&
                      !loading
                    }
                    adding={personalizedFetcher.state !== 'idle'}
                    onAdd={addPersonalized}
                  />
                </>
              )}
            </AddToBagGuard>
          </CartForm>
        </>
      ) : null}
    </div>
  );
}
