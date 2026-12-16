import {metalTone} from '~/lib/product-page/option-kind';

const GOLD_TONE = '#c9a253';

/** The model material tone for a selected colour or metal option, or null. */
export function modelColorTone(value?: string | null): string | null {
  const selected = value?.trim();
  return selected ? metalTone(selected) : null;
}

/** Tone to apply over the original model material, or null to keep it. */
export function modelColorOverride(value?: string | null): string | null {
  const tone = modelColorTone(value);
  return tone && tone !== GOLD_TONE ? tone : null;
}
