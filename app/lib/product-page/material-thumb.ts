/** A variant as far as the material thumbnail needs it. */
export type ThumbVariant = {
  image?: {url: string} | null;
  selectedOptions?: ReadonlyArray<{name: string; value: string}> | null;
};

/** An option value as Hydrogen's `getProductOptions` maps it. */
export type ThumbValue = {
  name: string;
  swatch?: {
    color?: string | null;
    image?: {previewImage?: {url: string} | null} | null;
  } | null;
  /** The variant with this value and the current values of the other options. */
  variant?: ThumbVariant | null;
  /** The first variant with this value, available ones first. */
  firstSelectableVariant?: ThumbVariant | null;
};

export type MaterialThumb =
  | {
      kind: 'image';
      url: string;
      source:
        'swatch' | 'matching-variant' | 'first-selectable' | 'any-variant';
    }
  | {kind: 'dot'};

type Selected = ReadonlyArray<{name: string; value: string}>;

const urlKey = (url: string) => url.split('?')[0];

function valueOf(
  variant: ThumbVariant,
  optionName: string,
): string | undefined {
  return variant.selectedOptions?.find((option) => option.name === optionName)
    ?.value;
}

function matchesOthers(
  variant: ThumbVariant,
  optionName: string,
  valueName: string,
  selected: Selected,
): boolean {
  if (valueOf(variant, optionName) !== valueName) return false;
  const options = variant.selectedOptions ?? [];
  return selected
    .filter((option) => option.name !== optionName)
    .every((wanted) =>
      options.some(
        (option) =>
          option.name === wanted.name && option.value === wanted.value,
      ),
    );
}

/**
 * The thumbnail of a material option value (Gold, Silver...):
 * 1. a Shopify swatch image for the value;
 * 2. otherwise a variant image, trying in order the variant with this value
 *    and the other current selections, the first selectable variant, then any
 *    known variant with this value. An image that a variant of another value
 *    also uses is skipped while a candidate with its own image exists, so a
 *    product whose Silver variants carry the Gold photo still shows silver
 *    where Shopify has one. If every candidate is shared, the order above wins;
 * 3. otherwise a dot (the caller paints the metal tone and keeps the label).
 *
 * `knownVariants` is every variant the page loaded (selected, adjacent and
 * first selectable variants); unknown variants are never fetched.
 */
export function materialThumb({
  optionName,
  value,
  selected,
  knownVariants,
}: {
  optionName: string;
  value: ThumbValue;
  selected: Selected;
  knownVariants: ReadonlyArray<ThumbVariant>;
}): MaterialThumb {
  const swatchImage = value.swatch?.image?.previewImage?.url;
  if (swatchImage) return {kind: 'image', url: swatchImage, source: 'swatch'};

  type Candidate = {
    url: string;
    source: Exclude<MaterialThumb, {kind: 'dot'}>['source'];
  };
  const candidates: Candidate[] = [];
  const add = (
    variant: ThumbVariant | null | undefined,
    source: Candidate['source'],
  ) => {
    const url = variant?.image?.url;
    if (url && valueOf(variant, optionName) === value.name)
      candidates.push({url, source});
  };
  if (
    value.variant &&
    matchesOthers(value.variant, optionName, value.name, selected)
  ) {
    add(value.variant, 'matching-variant');
  }
  add(value.firstSelectableVariant, 'first-selectable');
  add(value.variant, 'any-variant');
  knownVariants.forEach((variant) => add(variant, 'any-variant'));
  if (!candidates.length) return {kind: 'dot'};

  const usedByOthers = new Set(
    knownVariants
      .filter((variant) => {
        const own = valueOf(variant, optionName);
        return own !== undefined && own !== value.name;
      })
      .flatMap((variant) =>
        variant.image?.url ? [urlKey(variant.image.url)] : [],
      ),
  );
  const chosen =
    candidates.find((candidate) => !usedByOthers.has(urlKey(candidate.url))) ??
    candidates[0];
  return {kind: 'image', url: chosen.url, source: chosen.source};
}
