import {useLoaderData, data, type HeadersFunction} from 'react-router';
import type {Route} from './+types/cart';
import {translatorFromMatches, useTranslation} from '~/lib/i18n';
import type {CartQueryDataReturn} from '@shopify/hydrogen';
import {CartForm} from '@shopify/hydrogen';
import {CartMain} from '~/components/cart/CartMain';
import {
  hasCustomizationAttributes,
  type CustomizationError,
} from '~/lib/customization';
import {validateCartLinesCustomization} from '~/lib/customization.server';
import {syncPersonalizationAddons} from '~/lib/personalization-addon.server';
import {toSafeRedirectPath} from '~/lib/redirect';

/** 400 for a customization the product does not allow; the cart is left unchanged. */
function rejectCustomization(code: CustomizationError) {
  return data(
    {cart: null, errors: [{code}], warnings: [], analytics: {cartId: undefined}},
    {status: 400},
  );
}

export const meta: Route.MetaFunction = ({matches}) => {
  return [{title: `${translatorFromMatches(matches)('nav.shoppingBag')} | Jeweliette`}];
};

export const headers: HeadersFunction = ({actionHeaders}) => actionHeaders;

export async function action({request, context}: Route.ActionArgs) {
  const {cart} = context;

  const formData = await request.formData();

  const {action, inputs} = CartForm.getFormInput(formData);

  if (!action) {
    throw new Error('No action provided');
  }

  let status = 200;
  let result: CartQueryDataReturn;

  switch (action) {
    case CartForm.ACTIONS.LinesAdd: {
      const check = await validateCartLinesCustomization(context, inputs.lines);
      if (!check.ok) return rejectCustomization(check.error);
      result = await syncPersonalizationAddons(
        cart,
        await cart.addLines(check.lines),
      );
      break;
    }
    case CartForm.ACTIONS.LinesUpdate:
      // The storefront never changes a line's customization after it is added.
      if (
        inputs.lines.some((line) => hasCustomizationAttributes(line.attributes))
      ) {
        return rejectCustomization('not-customizable');
      }
      // A personalized piece's quantity change must reach its charge line.
      result = await syncPersonalizationAddons(
        cart,
        await cart.updateLines(inputs.lines),
      );
      break;
    case CartForm.ACTIONS.LinesRemove:
      // Removing only the charge line is undone: the piece is still personalized.
      result = await syncPersonalizationAddons(
        cart,
        await cart.removeLines(inputs.lineIds),
      );
      break;
    case CartForm.ACTIONS.DiscountCodesUpdate: {
      const formDiscountCode = inputs.discountCode;

      // User inputted discount code
      const discountCodes = (
        formDiscountCode ? [formDiscountCode] : []
      ) as string[];

      // Combine discount codes already applied on cart
      discountCodes.push(...inputs.discountCodes);

      result = await cart.updateDiscountCodes(discountCodes);
      break;
    }
    case CartForm.ACTIONS.GiftCardCodesAdd: {
      const formGiftCardCode = inputs.giftCardCode;

      const giftCardCodes = (
        formGiftCardCode ? [formGiftCardCode] : []
      ) as string[];

      result = await cart.addGiftCardCodes(giftCardCodes);
      break;
    }
    case CartForm.ACTIONS.GiftCardCodesRemove: {
      const appliedGiftCardIds = inputs.giftCardCodes as string[];
      result = await cart.removeGiftCardCodes(appliedGiftCardIds);
      break;
    }
    case CartForm.ACTIONS.BuyerIdentityUpdate: {
      result = await cart.updateBuyerIdentity({
        ...inputs.buyerIdentity,
      });
      break;
    }
    default:
      throw new Error(`${action} cart action is not defined`);
  }

  const cartId = result?.cart?.id;
  const headers = cartId ? cart.setCartId(result.cart.id) : new Headers();
  const {cart: cartResult, errors, warnings} = result;

  const redirectTo = toSafeRedirectPath(
    formData.get('redirectTo'),
    request.url,
    '',
  );
  if (redirectTo) {
    status = 303;
    headers.set('Location', redirectTo);
  }

  return data(
    {
      cart: cartResult,
      errors,
      warnings,
      analytics: {
        cartId,
      },
    },
    {status, headers},
  );
}

export async function loader({context}: Route.LoaderArgs) {
  const {cart} = context;
  return await cart.get();
}

export default function Cart() {
  const cart = useLoaderData<typeof loader>();
  const t = useTranslation();

  return (
    <div className="pb-12">
      <header className="mx-auto max-w-3xl px-[5vw] pt-12">
        <p className="text-xs uppercase tracking-[0.2em] text-primary">
          {t('common.yourSelection')}
        </p>
        <h1 className="mt-4 font-display text-4xl">
          {t('nav.shoppingBag')}
        </h1>
      </header>

      <CartMain layout="page" cart={cart} />
    </div>
  );
}
