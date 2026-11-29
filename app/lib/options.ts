import {normalizeValue} from './metafields';

/**
 * Option names that behave like a colour or a size on product pages.
 *
 * Shopify localises option names (`Color` → `Cor` → `Couleur`), so the app
 * must recognise the localized word instead of a single English spelling.
 * Matching is token-based so `Cor da banda` and `Band color` are recognised
 * too. Keep this in one place so the form, cards, materials and
 * recommendations agree.
 */
const COLOR_TOKENS = new Set([
  'color',
  'colour',
  'cor',
  'couleur',
  'finish',
  'acabamento',
  'finition',
  'metal',
  'metalico',
  'metallique',
]);

const SIZE_TOKENS = new Set(['size', 'tamanho', 'taille']);

function hasToken(name: string, tokens: Set<string>): boolean {
  return normalizeValue(name)
    .split('-')
    .some((token) => tokens.has(token));
}

export function isColorOption(name: string): boolean {
  return hasToken(name, COLOR_TOKENS);
}

export function isSizeOption(name: string): boolean {
  return hasToken(name, SIZE_TOKENS);
}

/**
 * The colour option the Personalize dialog offers (e.g. Gold / Silver on a
 * ring): the first colour option with a real choice, or null.
 */
export function personalizationColorOption<
  T extends {name: string; optionValues: readonly unknown[]},
>(options: readonly T[]): T | null {
  return (
    options.find(
      (option) => isColorOption(option.name) && option.optionValues.length > 1,
    ) ?? null
  );
}

/** The value of the first colour option (e.g. "Gold"), or null when there is none. */
export function selectedColorValue(
  selectedOptions?: ReadonlyArray<{name: string; value: string}> | null,
): string | null {
  return (
    selectedOptions?.find((option) => isColorOption(option.name))?.value ?? null
  );
}

/**
 * Whether the product page shows an option's picker. A colour is always shown,
 * even with one value, so the shopper sees the finish (e.g. gold); other
 * options are shown only when there is a choice to make.
 */
export function isVisibleProductOption(
  name: string,
  valueCount: number,
): boolean {
  if (valueCount < 1) return false;
  return valueCount > 1 || isColorOption(name);
}
