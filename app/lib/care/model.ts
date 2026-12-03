/**
 * The US-077 care data model in Shopify, shared by the storefront and the
 * `care:sync` script. No imports, so the script can load it with Node's type
 * stripping. See docs/care.md.
 *
 * - One metaobject definition, `jeweliette_care_profile`: a reusable care
 *   profile written for one exact combination of materials and components.
 * - One product metafield, `jeweliette.care_profile`: a single reference to
 *   the profile that covers the complete product. A product never gets more
 *   than one profile, so conflicting instructions are never shown together.
 */

export const CARE_PROFILE_TYPE = 'jeweliette_care_profile';

export const CARE_METAFIELD_NAMESPACE = 'jeweliette';
export const CARE_METAFIELD_KEY = 'care_profile';

/** Field keys of the care profile metaobject. */
export const CARE_FIELD = {
  title: 'title',
  materials: 'materials',
  usagePrecautions: 'usage_precautions',
  cleaning: 'cleaning',
  drying: 'drying',
  storage: 'storage',
  longTermMaintenance: 'long_term_maintenance',
  waterGuidance: 'watch_water_guidance',
  approved: 'approved',
  generalFallback: 'general_fallback',
} as const;

/** The care topics in display order. */
export const CARE_SECTION_KEYS = [
  'usagePrecautions',
  'cleaning',
  'drying',
  'storage',
  'longTermMaintenance',
] as const;

export type CareSectionKey = (typeof CARE_SECTION_KEYS)[number];

/** How many profiles the storefront reads when it looks for a general fallback. */
export const CARE_FALLBACK_SCAN_LIMIT = 25;
