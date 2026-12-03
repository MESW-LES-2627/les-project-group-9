/**
 * US-077 product care: reads Shopify care profiles and decides what the
 * product page may show. Pure; returns data and status codes, not display text.
 *
 * Rules (docs/care.md):
 * - only profiles whose `approved` field is exactly `true` are shown;
 * - a product shows one profile at most, so instructions never conflict;
 * - without an approved assigned profile, an approved general fallback is
 *   shown; without one, the page asks the shopper to contact the store;
 * - watch water guidance is shown only from the approved profile assigned to
 *   that watch, never from a fallback and never for other products.
 */
import {
  CARE_PROFILE_TYPE,
  CARE_SECTION_KEYS,
  type CareSectionKey,
} from './model.ts';

type FieldValue = {value?: string | null} | null | undefined;

/** A care profile metaobject as the Storefront API returns it. */
export type CareProfileNode = {
  type?: string | null;
  handle?: string | null;
  materials?: FieldValue;
  usagePrecautions?: FieldValue;
  cleaning?: FieldValue;
  drying?: FieldValue;
  storage?: FieldValue;
  longTermMaintenance?: FieldValue;
  waterGuidance?: FieldValue;
  approved?: FieldValue;
  generalFallback?: FieldValue;
};

export type CareSection = {key: CareSectionKey; paragraphs: string[]};

/** An approved profile, ready to render. Text is Shopify content in the active language. */
export type CareProfileView = {
  handle: string;
  materials: string[];
  sections: CareSection[];
  /** Only set for the approved profile assigned to a watch. */
  waterGuidance: string[] | null;
};

export type ProductCare =
  | {status: 'profile'; profile: CareProfileView}
  | {status: 'fallback'; profile: CareProfileView}
  | {status: 'contact'};

/** Splits multi-line text into trimmed, non-empty paragraphs. */
export function toParagraphs(value?: string | null): string[] {
  if (!value) return [];
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/** A `list.single_line_text_field` value as trimmed, unique, non-empty text. */
export function parseTextList(value?: string | null): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    const items = parsed
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean);
    return Array.from(new Set(items));
  } catch {
    return [];
  }
}

type ParsedProfile = CareProfileView & {generalFallback: boolean};

/**
 * Returns the profile only when it is a care profile, approved, and has at
 * least one care topic. Anything else is treated as absent.
 */
export function parseApprovedProfile(
  node: CareProfileNode | null | undefined,
): ParsedProfile | null {
  if (!node || node.type !== CARE_PROFILE_TYPE || !node.handle) return null;
  if (node.approved?.value !== 'true') return null;

  const sections = CARE_SECTION_KEYS.map((key) => ({
    key,
    paragraphs: toParagraphs(node[key]?.value),
  })).filter((section) => section.paragraphs.length > 0);
  if (sections.length === 0) return null;

  const water = toParagraphs(node.waterGuidance?.value);
  return {
    handle: node.handle,
    materials: parseTextList(node.materials?.value),
    sections,
    waterGuidance: water.length > 0 ? water : null,
    generalFallback: node.generalFallback?.value === 'true',
  };
}

function toView(profile: ParsedProfile, showWater: boolean): CareProfileView {
  return {
    handle: profile.handle,
    materials: profile.materials,
    sections: profile.sections,
    waterGuidance: showWater ? profile.waterGuidance : null,
  };
}

/** The first approved general fallback, in the order given. */
export function findFallback(
  nodes: Array<CareProfileNode | null | undefined>,
): ParsedProfile | null {
  for (const node of nodes) {
    const profile = parseApprovedProfile(node);
    if (profile?.generalFallback) return profile;
  }
  return null;
}

/**
 * Decides what the care section shows. `fallbacks` is only consulted when the
 * product has no approved profile of its own.
 */
export function resolveProductCare({
  assigned,
  fallbacks = [],
  isWatch,
}: {
  assigned: CareProfileNode | null | undefined;
  fallbacks?: Array<CareProfileNode | null | undefined>;
  isWatch: boolean;
}): ProductCare {
  const own = parseApprovedProfile(assigned);
  if (own) {
    return own.generalFallback
      ? {status: 'fallback', profile: toView(own, false)}
      : {status: 'profile', profile: toView(own, isWatch)};
  }

  const fallback = findFallback(fallbacks);
  return fallback
    ? {status: 'fallback', profile: toView(fallback, false)}
    : {status: 'contact'};
}

/** True when the product's own approved profile is enough (no fallback lookup needed). */
export function hasApprovedProfile(
  assigned: CareProfileNode | null | undefined,
): boolean {
  return parseApprovedProfile(assigned) !== null;
}

/** Storefront fields of a care profile, aliased to the `CareProfileNode` shape. */
export const JEWELIETTE_CARE_PROFILE_FRAGMENT = `#graphql
  fragment JewelietteCareProfile on Metaobject {
    type
    handle
    materials: field(key: "materials") { value }
    usagePrecautions: field(key: "usage_precautions") { value }
    cleaning: field(key: "cleaning") { value }
    drying: field(key: "drying") { value }
    storage: field(key: "storage") { value }
    longTermMaintenance: field(key: "long_term_maintenance") { value }
    waterGuidance: field(key: "watch_water_guidance") { value }
    approved: field(key: "approved") { value }
    generalFallback: field(key: "general_fallback") { value }
  }
` as const;
