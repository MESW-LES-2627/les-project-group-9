import {normalizeValue} from '~/lib/metafields';
import {isColorOption, isSizeOption} from '~/lib/options';

/**
 * How the product page presents a Shopify option:
 * - `size`: a size word in the option name (existing `isSizeOption`);
 * - `material`: the name says material/metal/finish/plating, or it is a
 *   colour/finish word (existing `isColorOption`) and every value is a known
 *   metal (Gold, Silver, Rose gold, Platinum, in EN/PT/FR);
 * - `colour`: a colour word with any value that is not a known metal;
 * - `text`: anything else.
 * One unknown value keeps a colour-named option a colour selector, so a
 * value is never presented as a metal it is not. Option names and values are
 * only read; nothing is renamed.
 */
export type OptionKind = 'size' | 'material' | 'colour' | 'text';

const MATERIAL_NAME_TOKENS = new Set([
  'material',
  'materials',
  'metal',
  'finish',
  'plating',
  'materia',
  'materiais',
  'acabamento',
  'banho',
  'matiere',
  'finition',
  'placage',
]);

const GOLD = '#c9a253';
const SILVER = '#bfc2c5';
const ROSE = '#d3a08a';
const PLATINUM = '#d6d6d3';

/** Flat tone per known metal value (normalized with `normalizeValue`). */
const METAL_TONES: Record<string, string> = {
  gold: GOLD,
  'yellow-gold': GOLD,
  'gold-plated': GOLD,
  ouro: GOLD,
  dourado: GOLD,
  or: GOLD,
  dore: GOLD,
  silver: SILVER,
  'sterling-silver': SILVER,
  prata: SILVER,
  prateado: SILVER,
  argent: SILVER,
  argente: SILVER,
  'rose-gold': ROSE,
  'ouro-rosa': ROSE,
  'or-rose': ROSE,
  rose: ROSE,
  platinum: PLATINUM,
  platina: PLATINUM,
  platine: PLATINUM,
};

/** The tone of a known metal value, or null for any other value. */
export function metalTone(value: string): string | null {
  return METAL_TONES[normalizeValue(value)] ?? null;
}

function hasMaterialName(name: string): boolean {
  return normalizeValue(name)
    .split('-')
    .some((token) => MATERIAL_NAME_TOKENS.has(token));
}

/** The kind of selector for an option, from its name and its value names. */
export function optionKind(
  name: string,
  values: readonly string[],
): OptionKind {
  if (isSizeOption(name)) return 'size';
  if (hasMaterialName(name)) return 'material';
  if (isColorOption(name)) {
    return values.length > 0 &&
      values.every((value) => metalTone(value) !== null)
      ? 'material'
      : 'colour';
  }
  return 'text';
}
