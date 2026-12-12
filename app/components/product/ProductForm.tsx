import {useRef, useState, type ReactNode, type RefObject} from 'react';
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
import {RingSizeHelp} from '~/components/product/RingSizeHelp';
import {ProductOptionSelector} from '~/components/product/ProductOptionSelector';
import {PRODUCT_SECONDARY_ACTION} from '~/components/product/product-page-layout';
import {Icon} from '~/components/shared/Icon';
import type {ThumbVariant} from '~/lib/product-page/material-thumb';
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

type Props = {
  productOptions: MappedProductOptions[];
  selectedVariant: SelectedVariant;
  allergens?: {value: string} | null;
  /** True for products in the "Rings" category. Enables the ring size helper. */
  isRing?: boolean;
  /** Options the admin allowed; `null` hides the customization panel. */
  customization?: Customization | null;
  /** Every variant the page loaded, for the material thumbnails. */
  knownVariants?: ReadonlyArray<ThumbVariant>;
  /** Receives the one Add to bag button, so the compact bar can forward clicks to it. */
  addButtonRef?: RefObject<HTMLButtonElement>;
  /** A square action beside Add to bag (the favourite button). */
  besideAdd?: ReactNode;
  /** Secondary actions after Personalize (try-on, fitting room), with stable keys. */
  secondaryActions?: Array<{key: string; node: ReactNode}>;
};

export function ProductForm({
  productOptions,
  selectedVariant,
  allergens,
  isRing = false,
  customization = null,
  knownVariants = [],
  addButtonRef,
  besideAdd,
  secondaryActions = [],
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

  // "Add to bag" sends the plain piece; gem colour and engraving come from the dialog.
  const lines = cartLines(selectedVariant, []);
  const personalizedAttributes = customizationAttributes(customization, choice);
  const personalizedLines = cartLines(selectedVariant, personalizedAttributes);

  const personalize = customization ? (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={() => setPersonalizeOpen(true)}
      className={PRODUCT_SECONDARY_ACTION}
    >
      <Icon name="sparkle" size={16} />
      {t('product.customize.sectionTitle')}
    </button>
  ) : null;
  // Add to bag stays primary; Personalize, try-on and the fitting room are
  // quieter outlined buttons: one full width, two in two columns, three with
  // Personalize on its own row.
  const secondary = [
    ...(personalize ? [{key: 'personalize', node: personalize}] : []),
    ...secondaryActions,
  ];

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
          <ProductOptionSelector
            key={option.name}
            option={option}
            selectedOptions={selectedVariant?.selectedOptions ?? []}
            knownVariants={knownVariants}
          >
            {isRing && isSizeOption(option.name) ? <RingSizeHelp /> : null}
          </ProductOptionSelector>
        ))}

      <div data-product-actions className="space-y-2">
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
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
                    {({onClick, loading}) => (
                      <button
                        ref={addButtonRef}
                        type="submit"
                        disabled={
                          !selectedVariant ||
                          !selectedVariant.availableForSale ||
                          fetcher.state !== 'idle' ||
                          loading
                        }
                        onClick={onClick}
                        className="flex min-h-[52px] w-full items-center justify-center rounded-[4px] bg-primary px-3 text-center text-xs font-medium uppercase tracking-widest text-white transition-colors hover:bg-bark disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {!selectedVariant?.availableForSale
                          ? t('product.soldOut')
                          : fetcher.state !== 'idle'
                            ? t('product.adding')
                            : t('product.addToBag')}
                      </button>
                    )}
                  </AddToBagGuard>
                </>
              )}
            </CartForm>
          </div>
          {besideAdd}
        </div>

        {secondary.length ? (
          <div
            data-secondary-actions={secondary.length}
            className={`grid gap-2 ${secondary.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}
          >
            {secondary.map((action, index) => (
              <div
                key={action.key}
                className={
                  secondary.length === 3 && index === 0
                    ? 'col-span-2'
                    : 'min-w-0'
                }
              >
                {action.node}
              </div>
            ))}
          </div>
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
