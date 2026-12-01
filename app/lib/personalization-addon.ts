import {
  hasCustomizationAttributes,
  parseProductCustomization,
} from '~/lib/customization';

/**
 * A cart line reduced to what the personalization charge (US-028) needs.
 * `addonVariantId` is the charge configured on the line's product, if any.
 */
export type AddonSyncLine = {
  id: string;
  quantity: number;
  merchandiseId: string;
  attributes?: ReadonlyArray<{key: string; value?: string | null}> | null;
  parentId: string | null;
  addonVariantId: string | null;
};

export type AddonSyncPlan = {
  add: Array<{
    merchandiseId: string;
    quantity: number;
    parent: {lineId: string};
  }>;
  update: Array<{id: string; quantity: number}>;
  remove: string[];
};

/**
 * What to change so every personalized piece carries exactly one charge
 * line with the same quantity, and no charge line exists without one.
 *
 * Shopify does not keep child lines in step with their parent (quantity
 * changes do not propagate, and a child can be removed on its own), so the
 * cart action runs this after every change. Removing the parent removes its
 * children in Shopify, so that case needs nothing here.
 */
export function planPersonalizationAddonSync(
  lines: readonly AddonSyncLine[],
): AddonSyncPlan {
  const plan: AddonSyncPlan = {add: [], update: [], remove: []};
  const knownAddonIds = new Set(
    lines.flatMap((line) => (line.addonVariantId ? [line.addonVariantId] : [])),
  );
  const kept = new Set<string>();

  for (const parent of lines) {
    const addonId = parent.addonVariantId;
    if (
      !addonId ||
      parent.parentId !== null ||
      parent.merchandiseId === addonId ||
      !hasCustomizationAttributes(parent.attributes)
    ) {
      continue;
    }

    const [charge, ...extra] = lines.filter(
      (line) => line.parentId === parent.id && line.merchandiseId === addonId,
    );
    if (!charge) {
      plan.add.push({
        merchandiseId: addonId,
        quantity: parent.quantity,
        parent: {lineId: parent.id},
      });
      continue;
    }

    kept.add(charge.id);
    if (charge.quantity !== parent.quantity) {
      plan.update.push({id: charge.id, quantity: parent.quantity});
    }
    plan.remove.push(...extra.map((line) => line.id));
  }

  for (const line of lines) {
    if (
      knownAddonIds.has(line.merchandiseId) &&
      !kept.has(line.id) &&
      !plan.remove.includes(line.id)
    ) {
      plan.remove.push(line.id);
    }
  }

  return plan;
}

/** True when the plan changes nothing. */
export function isEmptyAddonSyncPlan(plan: AddonSyncPlan): boolean {
  return !plan.add.length && !plan.update.length && !plan.remove.length;
}

type CartLineLike = {
  id: string;
  quantity: number;
  attributes?: ReadonlyArray<{key: string; value?: string | null}> | null;
  merchandise: {
    id: string;
    product?: Parameters<typeof parseProductCustomization>[0] | null;
  };
  parentRelationship?: {parent?: {id: string} | null} | null;
};

/** Maps Storefront API cart lines to the shape the sync plan reads. */
export function toAddonSyncLines(
  lines: readonly CartLineLike[],
): AddonSyncLine[] {
  return lines.map((line) => ({
    id: line.id,
    quantity: line.quantity,
    merchandiseId: line.merchandise.id,
    attributes: line.attributes ?? null,
    parentId: line.parentRelationship?.parent?.id ?? null,
    addonVariantId: line.merchandise.product
      ? (parseProductCustomization(line.merchandise.product)?.addon?.variantId ??
        null)
      : null,
  }));
}

/**
 * Tag on the personalization charge product in Shopify. That product must stay
 * published (the cart adds its variant), so storefront product lists hide it by
 * this tag instead. A convention, documented in docs/architecture.md.
 */
export const PERSONALIZATION_ADDON_TAG = 'personalization-addon';

/** `products(query:)` filter that leaves out the personalization charge product. */
export const HIDE_PERSONALIZATION_ADDON_QUERY = `tag_not:${PERSONALIZATION_ADDON_TAG}`;

/** True when the product is the personalization charge, not a piece to sell. */
export function isPersonalizationAddonProduct(product: {
  tags?: readonly string[] | null;
}): boolean {
  return (
    product.tags?.some(
      (tag) => tag.trim().toLowerCase() === PERSONALIZATION_ADDON_TAG,
    ) ?? false
  );
}

/**
 * Drops the personalization charge product from results whose query cannot
 * filter by tag (search, predictive search, recommendations).
 */
export function withoutPersonalizationAddon<
  T extends {tags?: readonly string[] | null},
>(products: readonly T[]): T[] {
  return products.filter((product) => !isPersonalizationAddonProduct(product));
}
