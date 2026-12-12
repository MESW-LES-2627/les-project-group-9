import {Icon} from '~/components/shared/Icon';
import {useFittingRoom} from '~/lib/fitting-room';
import {useTranslation} from '~/lib/i18n';
import {loginUrl} from '~/lib/redirect';
import {ProductActionButton} from './ProductActionButton';
import {PRODUCT_SECONDARY_ACTION} from './product-page-layout';

export function FittingRoomButton({
  variantId,
  title,
  canTryOn = true,
  className = '',
  variant = 'icon',
}: {
  variantId: string;
  title: string;
  /** Only variants with a try-on overlay belong in the fitting room. */
  canTryOn?: boolean;
  className?: string;
  /**
   * `icon`: the round icon button. `action`: an outlined button with a visible
   * label, the product page's secondary action (US-079); its visible text is
   * its accessible name and aria-pressed gives the state.
   */
  variant?: 'icon' | 'action';
}) {
  const {has, toggle, isLoggedIn} = useFittingRoom();
  const active = has(variantId);
  const t = useTranslation();

  if (!canTryOn) return null;

  const onClick = () => {
    if (!isLoggedIn) {
      window.location.assign(
        loginUrl(`${window.location.pathname}${window.location.search}`),
      );
      return;
    }

    toggle(variantId);
  };

  if (variant === 'action') {
    return (
      <button
        type="button"
        aria-pressed={active}
        onClick={onClick}
        className={`${PRODUCT_SECONDARY_ACTION} ${className}`}
      >
        <Icon name="hanger" size={16} />
        {active
          ? t('product.fittingRoomSaved')
          : t('product.fittingRoomAction')}
      </button>
    );
  }

  return (
    <ProductActionButton
      active={active}
      className={className}
      label={
        isLoggedIn
          ? active
            ? t('product.fittingRoomRemove', {title})
            : t('product.fittingRoomAdd', {title})
          : t('product.fittingRoomLogin', {title})
      }
      onClick={onClick}
    >
      <Icon name="hanger" size={18} />
    </ProductActionButton>
  );
}
