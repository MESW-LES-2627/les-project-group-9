import {normalizeValue} from '~/lib/metafields';
import type {MoneyAmount} from '~/lib/personalization';
import {
  parseEngravingArea,
  toPreviewImage,
  type EngravingArea,
  type PreviewImage,
} from '~/lib/customization-preview';

export const ENGRAVING_LENGTH_CAP = 40;

/**
 * Letters (including accents), combining marks, numbers, spaces and the simple
 * punctuation we allow on a piece. Notably absent: emoji, markup, control
 * characters, zero-width and bidi controls, newlines and tabs.
 */
export const ENGRAVING_ALLOWED_PATTERN =
  /^[\p{L}\p{M}\p{N} '’&.,!?+\-/:()]*$/u;

export type EngravingError = 'too-long' | 'invalid-characters';

export type GemColorChoice = {
  value: string;
  label: string;
  /** Photo of the piece with this gem and a blank plate (gem options only). */
  image?: PreviewImage | null;
  /** Small round picture of the gem, shown on the choice button (gem options only). */
  swatch?: PreviewImage | null;
};

export type ProductCustomization = {
  gemColors: GemColorChoice[];
  engravingMaxLength: number | null;
  previewImage?: PreviewImage | null;
  colorImages?: GemColorChoice[];
  engravingArea?: EngravingArea | null;
  /** The variant charged once per personalized piece (US-028), from Shopify. */
  addon?: PersonalizationAddon;
};

/** The personalization charge: a variant added as a child line of the piece. */
export type PersonalizationAddon = {
  variantId: string;
  price: MoneyAmount;
  availableForSale: boolean;
};

type ImageReference = {image?: Partial<PreviewImage> | null} | null;

type AddonReference = {
  id?: string;
  availableForSale?: boolean;
  price?: {amount?: string | null; currencyCode?: string | null} | null;
} | null;

/** A `gem_option` metaobject: `name` (text), `image` and `swatch` (files). */
type GemOptionNode = {
  name?: {value?: string | null} | null;
  image?: {reference?: ImageReference} | null;
  swatch?: {reference?: ImageReference} | null;
};

type CustomizationMetafields = {
  customizable?: {value: string} | null;
  customizationGemColors?: {value: string} | null;
  customizationGemOptions?: {
    references?: {nodes: GemOptionNode[]} | null;
  } | null;
  engravingMaxLength?: {value: string} | null;
  personalizationImage?: {reference?: ImageReference} | null;
  personalizationColorImages?: {
    references?: {nodes: GemOptionNode[]} | null;
  } | null;
  engravingArea?: {value: string} | null;
  personalizationAddon?: {reference?: AddonReference} | null;
};

/**
 * The `custom.personalization_add_on` variant reference, or null when it is
 * missing or has no price (then personalization is free).
 */
export function parsePersonalizationAddon(
  reference?: AddonReference,
): PersonalizationAddon | null {
  const amount = reference?.price?.amount;
  const currencyCode = reference?.price?.currencyCode;
  if (!reference?.id || !amount || !currencyCode) return null;
  return {
    variantId: reference.id,
    price: {amount, currencyCode},
    availableForSale: reference.availableForSale !== false,
  };
}

/**
 * Gem choices from the `custom.customization_gem_options` metaobject list:
 * each entry's name becomes the choice, its image the preview photo and its
 * swatch the picture on the choice button. Entries without a name are skipped; duplicates keep the first.
 */
export function parseGemOptions(
  nodes?: readonly GemOptionNode[] | null,
): GemColorChoice[] {
  const choices = new Map<string, GemColorChoice>();
  for (const node of nodes ?? []) {
    const label = node.name?.value?.trim() ?? '';
    const slug = normalizeValue(label);
    if (!slug || choices.has(slug)) continue;
    const image = toPreviewImage(node.image?.reference?.image);
    const swatch = toPreviewImage(node.swatch?.reference?.image);
    choices.set(slug, {
      value: slug,
      label,
      ...(image ? {image} : {}),
      ...(swatch ? {swatch} : {}),
    });
  }
  return [...choices.values()];
}

export function parseGemColorChoices(value?: string | null): GemColorChoice[] {
  if (!value) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const choices = new Map<string, GemColorChoice>();
  for (const item of parsed) {
    if (typeof item !== 'string') continue;
    const label = item.trim();
    const slug = normalizeValue(label);
    if (slug && !choices.has(slug)) choices.set(slug, {value: slug, label});
  }
  return [...choices.values()];
}


export function parseEngravingMaxLength(value?: string | null): number | null {
  if (!value) return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return null;
  return Math.min(parsed, ENGRAVING_LENGTH_CAP);
}


export function parseProductCustomization(
  product: CustomizationMetafields,
): ProductCustomization | null {
  if (product.customizable?.value !== 'true') return null;

  // Gem options (with photos) replace the older plain-text gem colour list.
  const gemOptions = parseGemOptions(
    product.customizationGemOptions?.references?.nodes,
  );
  const gemColors = gemOptions.length
    ? gemOptions
    : parseGemColorChoices(product.customizationGemColors?.value);
  const engravingMaxLength = parseEngravingMaxLength(
    product.engravingMaxLength?.value,
  );

  if (gemColors.length === 0 && engravingMaxLength === null) return null;

  const previewImage = toPreviewImage(
    product.personalizationImage?.reference?.image,
  );
  const engravingArea = parseEngravingArea(product.engravingArea?.value);
  // Same `gem_option` entries (name + image); the name is a variant colour value.
  const colorImages = parseGemOptions(
    product.personalizationColorImages?.references?.nodes,
  ).filter((choice) => choice.image);
  const addon = parsePersonalizationAddon(
    product.personalizationAddon?.reference,
  );
  return {
    gemColors,
    engravingMaxLength,
    ...(previewImage ? {previewImage} : {}),
    ...(colorImages.length ? {colorImages} : {}),
    ...(engravingArea ? {engravingArea} : {}),
    ...(addon ? {addon} : {}),
  };
}

/**
 * The photo for the personalize preview, most specific first: the chosen
 * gem's image, the blank photo for the selected variant's colour, the
 * product's blank-plate image, then the fallback (the variant photo).
 */
export function customizationPreviewImage(
  customization: ProductCustomization,
  gemColor: string,
  fallback: PreviewImage | null,
  variantColor?: string | null,
): PreviewImage | null {
  const gem = customization.gemColors.find((color) => color.value === gemColor);
  const variantSlug = variantColor ? normalizeValue(variantColor) : '';
  const colorImage = variantSlug
    ? customization.colorImages?.find((color) => color.value === variantSlug)
        ?.image
    : null;
  return gem?.image ?? colorImage ?? customization.previewImage ?? fallback;
}

/**
 * The gem photo for a cart line, looked up by the stored gem colour label
 * (the `Gem color` attribute). Null when the gem has no photo.
 */
export function gemColorImageForLabel(
  customization: ProductCustomization | null,
  label?: string | null,
): PreviewImage | null {
  if (!customization || !label) return null;
  const slug = normalizeValue(label);
  return (
    customization.gemColors.find((color) => color.value === slug)?.image ?? null
  );
}

export function isAllowedGemColor(
  customization: ProductCustomization,
  value: string,
): boolean {
  return customization.gemColors.some((color) => color.value === value);
}

/**
 * Trims the text and composes accents, so the same name is stored one way.
 * Case is deliberately preserved: the shopper decides how the engraving reads.
 */
export function normalizeEngraving(value: string): string {
  return value
    .normalize('NFC')
    .replace(/\u00a0/g, ' ')
    .trim()
    .replace(/ {2,}/g, ' ');
}

/** Counts Unicode code points, so an accented character counts as one. */
function textLength(value: string): number {
  return [...value].length;
}

export function engravingLength(value: string): number {
  return textLength(normalizeEngraving(value));
}

function isAllowedEngravingText(value: string): boolean {
  // `$` can match before a trailing newline, so compare the whole match.
  return value.match(ENGRAVING_ALLOWED_PATTERN)?.[0] === value;
}

/** Shared client/server validation for an engraving option with a known limit. */
export function validateEngraving(
  maxLength: number,
  value: string,
): EngravingError | null {
  const text = normalizeEngraving(value);
  if (!text) return null;
  if (!isAllowedEngravingText(text)) return 'invalid-characters';
  if (textLength(text) > maxLength) return 'too-long';
  return null;
}

export function isEngravingWithinLimit(
  customization: ProductCustomization,
  text: string,
): boolean {
  const max = customization.engravingMaxLength;
  return max !== null && engravingLength(text) <= max;
}

/** Metafields the customization rules read, shared by the product page and the cart. */
export const PRODUCT_CUSTOMIZATION_FRAGMENT = `#graphql
  fragment ProductCustomizationFields on Product {
    customizable: metafield(namespace: "custom", key: "customizable") { value }
    customizationGemColors: metafield(namespace: "custom", key: "customization_gem_colors") { value }
    engravingMaxLength: metafield(namespace: "custom", key: "engraving_max_length") { value }
    customizationGemOptions: metafield(namespace: "custom", key: "customization_gem_options") {
      references(first: 20) {
        nodes {
          ... on Metaobject {
            name: field(key: "name") { value }
            image: field(key: "image") {
              reference {
                ... on MediaImage { image { url altText width height } }
              }
            }
            swatch: field(key: "swatch") {
              reference {
                ... on MediaImage { image { url altText width height } }
              }
            }
          }
        }
      }
    }
    personalizationImage: metafield(namespace: "custom", key: "personalization_image") {
      reference {
        ... on MediaImage { image { url altText width height } }
      }
    }
    engravingArea: metafield(namespace: "custom", key: "engraving_area") { value }
    personalizationAddon: metafield(namespace: "custom", key: "personalization_add_on") {
      reference {
        ... on ProductVariant { id availableForSale price { amount currencyCode } }
      }
    }
    personalizationColorImages: metafield(namespace: "custom", key: "personalization_color_images") {
      references(first: 20) {
        nodes {
          ... on Metaobject {
            name: field(key: "name") { value }
            image: field(key: "image") {
              reference {
                ... on MediaImage { image { url altText width height } }
              }
            }
          }
        }
      }
    }
  }
` as const;

/**
 * Cart line attribute keys. They are identifiers, not UI text: Shopify shows them as-is
 * at checkout and on the order, so they stay in English.
 */
export const CUSTOMIZATION_ATTRIBUTE = {
  gemColor: 'Gem color',
  engraving: 'Engraving',
} as const;

export type CustomizationField = keyof typeof CUSTOMIZATION_ATTRIBUTE;

export type CartAttribute = {key: string; value: string};

/** What the shopper picked on the product page. `gemColor` is a choice's slug. */
export type CustomizationChoice = {gemColor: string; engraving: string};

export type CustomizationError =
  | 'not-customizable'
  | 'gem-color-not-allowed'
  | 'engraving-not-allowed'
  | 'duplicate-attribute';

export type CustomizationValidation =
  | {ok: true; attributes: CartAttribute[]}
  | {ok: false; error: CustomizationError};

const CUSTOMIZATION_KEYS = new Set<string>(Object.values(CUSTOMIZATION_ATTRIBUTE));

/** Starting choice: the first allowed gem color and no engraving. */
export function initialCustomizationChoice(
  customization: ProductCustomization | null | undefined,
): CustomizationChoice {
  return {gemColor: customization?.gemColors[0]?.value ?? '', engraving: ''};
}

/**
 * Cart line attributes for the shopper's choice. The gem color is stored by its admin
 * label so the order reads naturally; an empty engraving is left out.
 */
export function customizationAttributes(
  customization: ProductCustomization | null | undefined,
  choice: CustomizationChoice,
): CartAttribute[] {
  if (!customization) return [];

  const attributes: CartAttribute[] = [];
  const color = customization.gemColors.find(
    (gemColor) => gemColor.value === choice.gemColor,
  );
  if (color) {
    attributes.push({key: CUSTOMIZATION_ATTRIBUTE.gemColor, value: color.label});
  }

  const engraving = normalizeEngraving(choice.engraving);
  if (engraving && customization.engravingMaxLength !== null) {
    attributes.push({key: CUSTOMIZATION_ATTRIBUTE.engraving, value: engraving});
  }
  return attributes;
}

/** True when any attribute is one of the customization keys. */
export function hasCustomizationAttributes(
  attributes?: ReadonlyArray<{key: string; value?: string | null}> | null,
): boolean {
  return (attributes ?? []).some((attribute) =>
    CUSTOMIZATION_KEYS.has(attribute.key),
  );
}

/**
 * Checks a cart line's customization attributes against the product's options.
 * Returns the attributes to store (gem color rewritten to the admin label, engraving
 * trimmed, other attributes untouched) or an error code.
 */
export function validateCustomizationAttributes(
  customization: ProductCustomization | null,
  attributes: readonly CartAttribute[],
): CustomizationValidation {
  const result: CartAttribute[] = [];
  const seen = new Set<string>();

  for (const attribute of attributes) {
    if (!CUSTOMIZATION_KEYS.has(attribute.key)) {
      result.push(attribute);
      continue;
    }
    if (!customization) return {ok: false, error: 'not-customizable'};
    if (seen.has(attribute.key)) return {ok: false, error: 'duplicate-attribute'};
    seen.add(attribute.key);

    if (attribute.key === CUSTOMIZATION_ATTRIBUTE.gemColor) {
      const slug = normalizeValue(attribute.value);
      if (!isAllowedGemColor(customization, slug)) {
        return {ok: false, error: 'gem-color-not-allowed'};
      }
      const color = customization.gemColors.find((gem) => gem.value === slug);
      result.push({key: attribute.key, value: color?.label ?? attribute.value});
      continue;
    }

    const engraving = normalizeEngraving(attribute.value);
    if (!engraving) continue;
    if (
      customization.engravingMaxLength === null ||
      validateEngraving(customization.engravingMaxLength, engraving) !== null
    ) {
      return {ok: false, error: 'engraving-not-allowed'};
    }
    result.push({key: attribute.key, value: engraving});
  }

  return {ok: true, attributes: result};
}

/**
 * The chosen gem's photo for a cart line, or null when the line has no gem
 * colour, the product has no photo for it, or the product data is not loaded
 * yet (an optimistic line).
 */
export function customizationLineImage(
  product: CustomizationMetafields | null | undefined,
  attributes?: ReadonlyArray<{key: string; value?: string | null}> | null,
): PreviewImage | null {
  if (!product) return null;
  const label = attributes?.find(
    (attribute) => attribute.key === CUSTOMIZATION_ATTRIBUTE.gemColor,
  )?.value;
  return gemColorImageForLabel(parseProductCustomization(product), label);
}

/** The customization details of a cart line, as field codes the UI labels itself. */
export function customizationLineDetails(
  attributes?: ReadonlyArray<{key: string; value?: string | null}> | null,
): Array<{field: CustomizationField; value: string}> {
  const fields = Object.entries(CUSTOMIZATION_ATTRIBUTE) as Array<
    [CustomizationField, string]
  >;

  return fields.flatMap(([field, key]) => {
    const value = attributes?.find((attribute) => attribute.key === key)?.value;
    return value ? [{field, value}] : [];
  });
}
