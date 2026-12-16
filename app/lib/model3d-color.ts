import {metalTone, optionKind} from '~/lib/product-page/option-kind';

type ColorOptionLike = {
  name: string;
  optionValues: ReadonlyArray<{name: string}>;
};

export type ModelColorState =
  | {kind: 'none'}
  | {kind: 'unsupported'}
  | {kind: 'default'; tone: string}
  | {kind: 'override'; tone: string};

/** The first option the product page presents as a colour or material. */
export function findModelColorOption<T extends ColorOptionLike>(
  options?: ReadonlyArray<T> | null,
): T | null {
  for (const option of options ?? []) {
    const kind = optionKind(
      option.name,
      option.optionValues.map((value) => value.name),
    );
    if (kind === 'material' || kind === 'colour') return option;
  }
  return null;
}

/** How the selected option maps onto the model's original material. */
export function resolveModelColor(
  value?: string | null,
  defaultColor?: string | null,
): ModelColorState {
  const selected = value?.trim();
  if (!selected) return {kind: 'none'};
  const tone = metalTone(selected);
  if (!tone) return {kind: 'unsupported'};
  const defaultTone = defaultColor?.trim() ? metalTone(defaultColor) : null;
  if (defaultTone === tone) return {kind: 'default', tone};
  return {kind: 'override', tone};
}
