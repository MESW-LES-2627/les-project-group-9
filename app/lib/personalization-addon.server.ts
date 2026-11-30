import type {
  CartQueryDataReturn,
  HydrogenRouterContextProvider,
} from '@shopify/hydrogen';
import type {CartApiQueryFragment} from 'storefrontapi.generated';
import {
  isEmptyAddonSyncPlan,
  planPersonalizationAddonSync,
  toAddonSyncLines,
} from '~/lib/personalization-addon';

type Cart = HydrogenRouterContextProvider['cart'];

/**
 * Brings the cart in line with the personalization charge (US-028): one
 * charge line per personalized piece, with the piece's quantity. Runs after
 * every cart change; returns the latest cart, or the given result when
 * nothing had to change or the cart is unavailable.
 */
export async function syncPersonalizationAddons(
  cart: Cart,
  result: CartQueryDataReturn,
): Promise<CartQueryDataReturn> {
  if (!result.cart || result.errors?.length) return result;

  // Mutations answer with Hydrogen's short mutate fragment (no lines), so read
  // the full cart: `cart.get()` uses CART_QUERY_FRAGMENT, which includes each
  // product's customization fields the generic `Cart` type does not know.
  const current = (await cart.get()) as CartApiQueryFragment | null;
  const lines = current?.lines?.nodes;
  if (!lines?.length) return result;

  const plan = planPersonalizationAddonSync(toAddonSyncLines(lines));
  if (isEmptyAddonSyncPlan(plan)) return result;

  let latest = result;
  if (plan.remove.length) latest = await cart.removeLines(plan.remove);
  if (plan.update.length) latest = await cart.updateLines(plan.update);
  if (plan.add.length) latest = await cart.addLines(plan.add);
  return latest;
}
