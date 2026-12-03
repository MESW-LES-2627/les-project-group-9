/**
 * US-077 care profiles kept in the repository (content/care/) and the plan the
 * `care:sync` script follows. Pure: validation, Admin API inputs and the plan.
 * See docs/care.md.
 *
 * Imports carry `.ts` extensions because the script loads this file with Node's
 * type stripping.
 */
import {
  CARE_FIELD,
  CARE_METAFIELD_KEY,
  CARE_METAFIELD_NAMESPACE,
  CARE_PROFILE_TYPE,
} from './model.ts';

/** One local profile file. `approved` is never stored locally: Shopify creates it as false. */
export type CareProfileDraft = {
  handle: string;
  title: string;
  materials: string[];
  usage_precautions: string;
  cleaning: string;
  drying: string;
  storage: string;
  long_term_maintenance: string;
  watch_water_guidance: string | null;
  general_fallback: boolean;
  /** Repository only, never sent to Shopify. */
  review_notes: {source_data: string[]; reviewer_checks: string[]};
};

export type CareAssignments = {
  assignments: Array<{product: string; profile: string; reason: string}>;
  unassigned: Array<{product: string; reason: string}>;
};

const HANDLE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_TITLE = 255;
const MAX_TEXT = 5000;
const SECTION_KEYS = [
  'usage_precautions',
  'cleaning',
  'drying',
  'storage',
  'long_term_maintenance',
] as const;
const PROFILE_KEYS = new Set<string>([
  'handle',
  'title',
  'materials',
  ...SECTION_KEYS,
  'watch_water_guidance',
  'general_fallback',
  'review_notes',
]);

type Result<T> = {ok: true; value: T} | {ok: false; errors: string[]};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim() !== '' && value.length <= max;

function textList(value: unknown, max = MAX_TITLE): string[] | null {
  if (!Array.isArray(value)) return null;
  if (!value.every((item) => isText(item, max))) return null;
  return value as string[];
}

/** Checks one profile file. Every care topic is required; unknown keys (such as `approved`) are rejected. */
export function validateProfile(raw: unknown): Result<CareProfileDraft> {
  if (!isRecord(raw)) return {ok: false, errors: ['must be a JSON object']};
  const errors: string[] = [];

  for (const key of Object.keys(raw)) {
    if (!PROFILE_KEYS.has(key)) {
      errors.push(
        key === 'approved'
          ? 'approved must not be set locally: profiles are created unapproved and approved in the Shopify admin'
          : `unknown field: ${key}`,
      );
    }
  }
  if (typeof raw.handle !== 'string' || !HANDLE.test(raw.handle)) {
    errors.push('handle must be a lowercase slug');
  }
  if (!isText(raw.title, MAX_TITLE)) errors.push('title is required');
  for (const key of SECTION_KEYS) {
    if (!isText(raw[key], MAX_TEXT)) errors.push(`${key} is required`);
  }
  if (typeof raw.general_fallback !== 'boolean') {
    errors.push('general_fallback must be true or false');
  }

  const materials = textList(raw.materials);
  if (!materials) {
    errors.push('materials must be a list of text');
  } else if (raw.general_fallback === true && materials.length > 0) {
    errors.push('a general fallback must not name materials');
  } else if (raw.general_fallback === false && materials.length === 0) {
    errors.push('materials must name every material and component the profile covers');
  }

  const water = raw.watch_water_guidance;
  if (water !== null && !isText(water, MAX_TEXT)) {
    errors.push('watch_water_guidance must be text or null');
  } else if (water !== null && raw.general_fallback === true) {
    errors.push('a general fallback must not give watch water guidance');
  }

  const notes = raw.review_notes;
  if (
    !isRecord(notes) ||
    !textList(notes.source_data, MAX_TEXT)?.length ||
    !textList(notes.reviewer_checks, MAX_TEXT)?.length
  ) {
    errors.push('review_notes needs non-empty source_data and reviewer_checks lists');
  }

  return errors.length > 0
    ? {ok: false, errors}
    : {ok: true, value: raw as unknown as CareProfileDraft};
}

/** Cross-file rules: unique handles, at most one general fallback. */
export function validateProfileSet(profiles: CareProfileDraft[]): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const profile of profiles) {
    if (seen.has(profile.handle)) errors.push(`handle used twice: ${profile.handle}`);
    seen.add(profile.handle);
  }
  const fallbacks = profiles.filter((profile) => profile.general_fallback);
  if (fallbacks.length > 1) {
    errors.push(`only one general fallback is allowed (${fallbacks.map((p) => p.handle).join(', ')})`);
  }
  return errors;
}

/** Checks assignments.json against the profiles: one profile per product, never the fallback. */
export function validateAssignments(
  raw: unknown,
  profiles: CareProfileDraft[],
): Result<CareAssignments> {
  if (!isRecord(raw) || !Array.isArray(raw.assignments) || !Array.isArray(raw.unassigned)) {
    return {ok: false, errors: ['must have "assignments" and "unassigned" lists']};
  }
  const errors: string[] = [];
  const byHandle = new Map(profiles.map((profile) => [profile.handle, profile]));
  const products = new Set<string>();
  const addProduct = (product: unknown, where: string) => {
    if (typeof product !== 'string' || !HANDLE.test(product)) {
      errors.push(`${where}: product must be a product handle`);
      return;
    }
    if (products.has(product)) errors.push(`${where}: ${product} is listed more than once`);
    products.add(product);
  };

  raw.assignments.forEach((entry: unknown, index) => {
    const where = `assignments[${index}]`;
    if (!isRecord(entry)) return errors.push(`${where}: must be an object`);
    addProduct(entry.product, where);
    const profile = typeof entry.profile === 'string' ? byHandle.get(entry.profile) : undefined;
    if (!profile) errors.push(`${where}: unknown profile ${String(entry.profile)}`);
    else if (profile.general_fallback) {
      errors.push(`${where}: the general fallback is never assigned; leave the product unassigned`);
    }
    if (!isText(entry.reason, MAX_TEXT)) errors.push(`${where}: reason is required`);
  });
  raw.unassigned.forEach((entry: unknown, index) => {
    const where = `unassigned[${index}]`;
    if (!isRecord(entry)) return errors.push(`${where}: must be an object`);
    addProduct(entry.product, where);
    if (!isText(entry.reason, MAX_TEXT)) errors.push(`${where}: reason is required`);
  });

  return errors.length > 0
    ? {ok: false, errors}
    : {ok: true, value: raw as unknown as CareAssignments};
}

type FieldDefinition = {key: string; name: string; type: string; description?: string; required?: boolean};

/** The care profile fields, in admin order. */
export const CARE_FIELD_DEFINITIONS: FieldDefinition[] = [
  {key: CARE_FIELD.title, name: 'Title', type: 'single_line_text_field', required: true},
  {
    key: CARE_FIELD.materials,
    name: 'Materials and components covered',
    type: 'list.single_line_text_field',
    description: 'Every material and component of the complete product this profile was written for.',
  },
  {key: CARE_FIELD.usagePrecautions, name: 'Usage precautions', type: 'multi_line_text_field'},
  {key: CARE_FIELD.cleaning, name: 'Cleaning', type: 'multi_line_text_field'},
  {key: CARE_FIELD.drying, name: 'Drying', type: 'multi_line_text_field'},
  {key: CARE_FIELD.storage, name: 'Storage', type: 'multi_line_text_field'},
  {key: CARE_FIELD.longTermMaintenance, name: 'Long-term maintenance', type: 'multi_line_text_field'},
  {
    key: CARE_FIELD.waterGuidance,
    name: 'Watch water and maintenance guidance',
    type: 'multi_line_text_field',
    description:
      'Watches only: the approved water-exposure and maintenance information for this watch and strap. Leave empty if unknown; the storefront then shows none and never assumes water resistance.',
  },
  {
    key: CARE_FIELD.approved,
    name: 'Approved',
    type: 'boolean',
    description: 'Only approved profiles appear on the storefront. Set after checking the text with the merchant or manufacturer.',
  },
  {
    key: CARE_FIELD.generalFallback,
    name: 'General fallback',
    type: 'boolean',
    description: 'Shown, once approved, on products without an approved profile of their own. Must not give material-specific advice.',
  },
];

/** `metaobjectDefinitionCreate` input. Admin access is left to Shopify's default for merchant-owned types. */
export function careDefinitionInput() {
  return {
    type: CARE_PROFILE_TYPE,
    name: 'Care profile',
    description: 'Care instructions for one exact combination of materials and components (US-077).',
    displayNameKey: CARE_FIELD.title,
    access: {storefront: 'PUBLIC_READ'},
    capabilities: {translatable: {enabled: true}},
    fieldDefinitions: CARE_FIELD_DEFINITIONS,
  };
}

/** `metafieldDefinitionCreate` input: one care profile reference per product. */
export function careMetafieldDefinitionInput(definitionId: string) {
  return {
    namespace: CARE_METAFIELD_NAMESPACE,
    key: CARE_METAFIELD_KEY,
    name: 'Care profile',
    description: 'The one care profile written for this complete product (US-077). Leave empty when its materials are unclear.',
    ownerType: 'PRODUCT',
    type: 'metaobject_reference',
    validations: [{name: 'metaobject_definition_id', value: definitionId}],
    access: {storefront: 'PUBLIC_READ'},
    pin: true,
  };
}

/** `metaobjectCreate` input. Always unapproved; review notes stay in the repository. */
export function careProfileCreateInput(profile: CareProfileDraft) {
  const fields: Array<{key: string; value: string}> = [
    {key: CARE_FIELD.title, value: profile.title},
    {key: CARE_FIELD.materials, value: JSON.stringify(profile.materials)},
    {key: CARE_FIELD.usagePrecautions, value: profile.usage_precautions},
    {key: CARE_FIELD.cleaning, value: profile.cleaning},
    {key: CARE_FIELD.drying, value: profile.drying},
    {key: CARE_FIELD.storage, value: profile.storage},
    {key: CARE_FIELD.longTermMaintenance, value: profile.long_term_maintenance},
    {key: CARE_FIELD.approved, value: 'false'},
    {key: CARE_FIELD.generalFallback, value: String(profile.general_fallback)},
  ];
  if (profile.watch_water_guidance) {
    fields.push({key: CARE_FIELD.waterGuidance, value: profile.watch_water_guidance});
  }
  return {type: CARE_PROFILE_TYPE, handle: profile.handle, fields};
}

/** What the store already has, as read by the script. */
export type ExistingDefinition = {
  id: string;
  storefront: string | null;
  fields: Array<{key: string; type: string}>;
} | null;

export type ExistingMetafieldDefinition = {
  id: string;
  type: string;
  storefront: string | null;
  validations: Array<{name: string; value: string | null}>;
} | null;

export type StoreProduct = {
  id: string;
  handle: string;
  title: string;
  /** Handle of the referenced profile, or `other` for a value that is not one of ours. */
  current: {profileHandle: string | null; raw: string} | null;
};

/** Problems that stop the run before anything is written. */
export function definitionProblems(
  definition: ExistingDefinition,
  metafieldDefinition: ExistingMetafieldDefinition,
): string[] {
  const problems: string[] = [];
  if (definition) {
    for (const expected of CARE_FIELD_DEFINITIONS) {
      const actual = definition.fields.find((field) => field.key === expected.key);
      if (!actual) problems.push(`the ${CARE_PROFILE_TYPE} definition has no ${expected.key} field`);
      else if (actual.type !== expected.type) {
        problems.push(`${CARE_PROFILE_TYPE}.${expected.key} is ${actual.type}, expected ${expected.type}`);
      }
    }
    if (definition.storefront !== 'PUBLIC_READ') {
      problems.push(`the ${CARE_PROFILE_TYPE} definition has no storefront read access`);
    }
  }
  if (metafieldDefinition) {
    const name = `${CARE_METAFIELD_NAMESPACE}.${CARE_METAFIELD_KEY}`;
    if (metafieldDefinition.type !== 'metaobject_reference') {
      problems.push(`${name} is ${metafieldDefinition.type}, expected metaobject_reference`);
    }
    if (metafieldDefinition.storefront !== 'PUBLIC_READ') {
      problems.push(`${name} has no storefront read access`);
    }
    const target = metafieldDefinition.validations.find((v) => v.name === 'metaobject_definition_id')?.value;
    if (definition && target !== definition.id) {
      problems.push(`${name} does not reference the ${CARE_PROFILE_TYPE} definition`);
    }
    if (!definition) problems.push(`${name} exists without the ${CARE_PROFILE_TYPE} definition`);
  }
  return problems;
}

export type CareSyncPlan = {
  createDefinition: boolean;
  createMetafieldDefinition: boolean;
  createProfiles: CareProfileDraft[];
  existingProfiles: CareProfileDraft[];
  assign: Array<{product: StoreProduct; profile: string; reason: string}>;
  alreadyAssigned: Array<{product: StoreProduct; profile: string}>;
  /** Listed for a profile but already holding another value: never overwritten. */
  conflicts: Array<{product: StoreProduct; wanted: string; current: string}>;
  unassigned: Array<{product: StoreProduct; reason: string}>;
  /** Store products that assignments.json does not mention: untouched. */
  notListed: StoreProduct[];
  /** Handles in assignments.json that the store does not have. */
  missingProducts: string[];
};

/** Decides what a run creates; existing profiles and assignments are never changed. */
export function planCareSync({
  definition,
  metafieldDefinition,
  profiles,
  existingProfileHandles,
  assignments,
  products,
}: {
  definition: ExistingDefinition;
  metafieldDefinition: ExistingMetafieldDefinition;
  profiles: CareProfileDraft[];
  existingProfileHandles: Set<string>;
  assignments: CareAssignments;
  products: StoreProduct[];
}): CareSyncPlan {
  const byHandle = new Map(products.map((product) => [product.handle, product]));
  const listed = new Set<string>();
  const missingProducts: string[] = [];
  const plan: CareSyncPlan = {
    createDefinition: definition === null,
    createMetafieldDefinition: metafieldDefinition === null,
    createProfiles: profiles.filter((p) => !existingProfileHandles.has(p.handle)),
    existingProfiles: profiles.filter((p) => existingProfileHandles.has(p.handle)),
    assign: [],
    alreadyAssigned: [],
    conflicts: [],
    unassigned: [],
    notListed: [],
    missingProducts,
  };

  for (const {product: handle, profile, reason} of assignments.assignments) {
    listed.add(handle);
    const product = byHandle.get(handle);
    if (!product) {
      missingProducts.push(handle);
    } else if (!product.current) {
      plan.assign.push({product, profile, reason});
    } else if (product.current.profileHandle === profile) {
      plan.alreadyAssigned.push({product, profile});
    } else {
      plan.conflicts.push({
        product,
        wanted: profile,
        current: product.current.profileHandle ?? product.current.raw,
      });
    }
  }
  for (const {product: handle, reason} of assignments.unassigned) {
    listed.add(handle);
    const product = byHandle.get(handle);
    if (product) plan.unassigned.push({product, reason});
    else missingProducts.push(handle);
  }
  plan.notListed = products.filter((product) => !listed.has(product.handle));
  return plan;
}

/** The scopes a write run needs. */
export const CARE_SYNC_SCOPES = [
  'read_metaobject_definitions',
  'write_metaobject_definitions',
  'read_metaobjects',
  'write_metaobjects',
  'read_products',
  'write_products',
];
