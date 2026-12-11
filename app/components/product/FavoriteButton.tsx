import {Icon} from '~/components/shared/Icon';
import {useFavorites} from '~/lib/favorites';
import {useTranslation} from '~/lib/i18n';
import {loginUrl} from '~/lib/redirect';
import {ProductActionButton} from './ProductActionButton';

export function FavoriteButton({
  productId,
  title,
  className = '',
  shape,
}: {
  productId: string;
  title: string;
  className?: string;
  /** See ProductActionButton. */
  shape?: 'round' | 'square';
}) {
  const {has, toggle, isLoggedIn} = useFavorites();
  const active = has(productId);
  const t = useTranslation();

  return (
    <ProductActionButton
      active={active}
      className={className}
      shape={shape}
      label={
        isLoggedIn
          ? active
            ? t('product.favoriteRemove', {title})
            : t('product.favoriteAdd', {title})
          : t('product.favoriteLogin', {title})
      }
      onClick={() => {
        if (!isLoggedIn) {
          window.location.assign(
            loginUrl(`${window.location.pathname}${window.location.search}`),
          );
          return;
        }

        toggle(productId);
      }}
    >
      <Icon filled={active} name="heart" size={18} />
    </ProductActionButton>
  );
}
