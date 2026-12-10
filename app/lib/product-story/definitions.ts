/**
 * US-079: the Shopify definitions behind the product story, as Admin API
 * inputs, and the checks and plan used by `npm run story:sync`. Pure; only
 * imports the model so the script can load it with Node's type stripping.
 * See docs/product-story.md.
 */
import {
  STORY_FIELD,
  STORY_LAYOUTS,
  STORY_LIMITS,
  STORY_MAX_SECTIONS,
  STORY_MAX_VARIANTS,
  STORY_METAFIELD_KEY,
  STORY_METAFIELD_NAMESPACE,
  STORY_SECTION_TYPE,
} from './model.ts';

type Validation = {name: string; value: string};

type FieldDefinition = {
  key: string;
  name: string;
  type: string;
  required?: boolean;
  description?: string;
  validations?: Validation[];
};

const max = (value: number): Validation => ({name: 'max', value: String(value)});

/** Fields of the story section metaobject, in admin order. */
export const STORY_FIELD_DEFINITIONS: FieldDefinition[] = [
  {
    key: STORY_FIELD.title,
    name: 'Title',
    type: 'single_line_text_field',
    required: true,
    description: 'Admin label to find this section. Never shown to shoppers.',
  },
  {
    key: STORY_FIELD.layout,
    name: 'Layout',
    type: 'single_line_text_field',
    required: true,
    description:
      'text: heading and body only. wide_image: a wide image with an optional caption. image_text: an image beside the heading and body.',
    validations: [{name: 'choices', value: JSON.stringify(STORY_LAYOUTS)}],
  },
  {
    key: STORY_FIELD.heading,
    name: 'Heading',
    type: 'single_line_text_field',
    validations: [max(STORY_LIMITS.heading)],
  },
  {
    key: STORY_FIELD.body,
    name: 'Body',
    type: 'multi_line_text_field',
    description: 'Plain text; each line is a paragraph. State only what is true of this product.',
    validations: [max(STORY_LIMITS.body)],
  },
  {
    key: STORY_FIELD.image,
    name: 'Image',
    type: 'file_reference',
    description: 'Required for wide_image and image_text.',
    validations: [{name: 'file_type_options', value: JSON.stringify(['Image'])}],
  },
  {
    key: STORY_FIELD.imageAlt,
    name: 'Image alt text',
    type: 'single_line_text_field',
    description: 'Describes what the image shows. Required with an image: without it the image is not shown.',
    validations: [max(STORY_LIMITS.imageAlt)],
  },
  {
    key: STORY_FIELD.caption,
    name: 'Caption',
    type: 'single_line_text_field',
    validations: [max(STORY_LIMITS.caption)],
  },
  {
    key: STORY_FIELD.variants,
    name: 'Only for these variants',
    type: 'list.variant_reference',
    description:
      'Leave empty for a section that suits every variant. Set it only when the image really shows these variants.',
    validations: [{name: 'list.max', value: String(STORY_MAX_VARIANTS)}],
  },
];

/** `metaobjectDefinitionCreate` input. Draft/active is the per-section on/off switch. */
export function storyDefinitionInput() {
  return {
    type: STORY_SECTION_TYPE,
    name: 'Product story section',
    description: 'One editorial section of a product page story (US-079). Reusable across products.',
    displayNameKey: STORY_FIELD.title,
    access: {storefront: 'PUBLIC_READ'},
    capabilities: {translatable: {enabled: true}, publishable: {enabled: true}},
    fieldDefinitions: STORY_FIELD_DEFINITIONS,
  };
}

/** `metafieldDefinitionCreate` input: the ordered sections of one product. */
export function storyMetafieldDefinitionInput(definitionId: string) {
  return {
    namespace: STORY_METAFIELD_NAMESPACE,
    key: STORY_METAFIELD_KEY,
    name: 'Story sections',
    description: `Editorial sections shown on the product page, in this order (US-079). Up to ${STORY_MAX_SECTIONS}.`,
    ownerType: 'PRODUCT',
    type: 'list.metaobject_reference',
    validations: [
      {name: 'metaobject_definition_id', value: definitionId},
      {name: 'list.max', value: String(STORY_MAX_SECTIONS)},
    ],
    access: {storefront: 'PUBLIC_READ'},
    pin: true,
  };
}

export type ExistingStoryDefinition = {
  id: string;
  storefront: string | null;
  translatable: boolean;
  publishable: boolean;
  fields: Array<{key: string; type: string}>;
} | null;

export type ExistingStoryMetafieldDefinition = {
  id: string;
  type: string;
  storefront: string | null;
  validations: Array<{name: string; value: string | null}>;
} | null;

/** Differences that make existing definitions unusable; the script stops on any. */
export function storyDefinitionProblems(
  definition: ExistingStoryDefinition,
  metafieldDefinition: ExistingStoryMetafieldDefinition,
): string[] {
  const problems: string[] = [];
  if (definition) {
    for (const expected of STORY_FIELD_DEFINITIONS) {
      const actual = definition.fields.find((field) => field.key === expected.key);
      if (!actual) problems.push(`the ${STORY_SECTION_TYPE} definition has no ${expected.key} field`);
      else if (actual.type !== expected.type) {
        problems.push(`${STORY_SECTION_TYPE}.${expected.key} is ${actual.type}, expected ${expected.type}`);
      }
    }
    if (definition.storefront !== 'PUBLIC_READ') {
      problems.push(`the ${STORY_SECTION_TYPE} definition has no storefront read access`);
    }
    if (!definition.translatable) problems.push(`the ${STORY_SECTION_TYPE} definition is not translatable`);
    if (!definition.publishable) problems.push(`the ${STORY_SECTION_TYPE} definition has no draft/active status`);
  }
  if (metafieldDefinition) {
    const name = `${STORY_METAFIELD_NAMESPACE}.${STORY_METAFIELD_KEY}`;
    if (metafieldDefinition.type !== 'list.metaobject_reference') {
      problems.push(`${name} is ${metafieldDefinition.type}, expected list.metaobject_reference`);
    }
    if (metafieldDefinition.storefront !== 'PUBLIC_READ') {
      problems.push(`${name} has no storefront read access`);
    }
    const target = metafieldDefinition.validations.find((v) => v.name === 'metaobject_definition_id')?.value;
    if (definition && target !== definition.id) {
      problems.push(`${name} does not reference the ${STORY_SECTION_TYPE} definition`);
    }
    if (!definition) problems.push(`${name} exists without the ${STORY_SECTION_TYPE} definition`);
  }
  return problems;
}

export type StorySyncPlan = {createDefinition: boolean; createMetafieldDefinition: boolean};

/** What a write run would create. It never updates or deletes. */
export function planStorySync(
  definition: ExistingStoryDefinition,
  metafieldDefinition: ExistingStoryMetafieldDefinition,
): StorySyncPlan {
  return {createDefinition: !definition, createMetafieldDefinition: !metafieldDefinition};
}

/**
 * Admin scopes the story app needs: definitions only. It creates no sections,
 * uploads no files and assigns nothing; the merchant does that in the admin.
 */
export const STORY_SYNC_SCOPES = [
  'read_metaobject_definitions',
  'write_metaobject_definitions',
  'read_products',
  'write_products',
];
