import {describe, expect, it} from 'vitest';
import {
  STORY_FIELD_DEFINITIONS,
  STORY_SYNC_SCOPES,
  planStorySync,
  storyDefinitionInput,
  storyDefinitionProblems,
  storyMetafieldDefinitionInput,
  type ExistingStoryDefinition,
  type ExistingStoryMetafieldDefinition,
} from '~/lib/product-story/definitions';

const DEFINITION_ID = 'gid://shopify/MetaobjectDefinition/9';

function existingDefinition(overrides: Partial<NonNullable<ExistingStoryDefinition>> = {}): ExistingStoryDefinition {
  return {
    id: DEFINITION_ID,
    storefront: 'PUBLIC_READ',
    translatable: true,
    publishable: true,
    fields: STORY_FIELD_DEFINITIONS.map(({key, type}) => ({key, type})),
    ...overrides,
  };
}

function existingMetafield(
  overrides: Partial<NonNullable<ExistingStoryMetafieldDefinition>> = {},
): ExistingStoryMetafieldDefinition {
  return {
    id: 'gid://shopify/MetafieldDefinition/1',
    type: 'list.metaobject_reference',
    storefront: 'PUBLIC_READ',
    validations: [{name: 'metaobject_definition_id', value: DEFINITION_ID}],
    ...overrides,
  };
}

describe('story definitions', () => {
  it('defines the approved fields, limits and layouts, without HTML or styling fields', () => {
    const byKey = Object.fromEntries(STORY_FIELD_DEFINITIONS.map((field) => [field.key, field]));
    expect(Object.keys(byKey)).toEqual(['title', 'layout', 'heading', 'body', 'image', 'image_alt', 'caption', 'variants']);
    expect(byKey.layout.validations).toEqual([{name: 'choices', value: '["text","wide_image","image_text"]'}]);
    expect(byKey.heading.validations).toEqual([{name: 'max', value: '90'}]);
    expect(byKey.body).toMatchObject({type: 'multi_line_text_field', validations: [{name: 'max', value: '700'}]});
    expect(byKey.image_alt.validations).toEqual([{name: 'max', value: '250'}]);
    expect(byKey.caption.validations).toEqual([{name: 'max', value: '160'}]);
    expect(byKey.image).toMatchObject({type: 'file_reference', validations: [{name: 'file_type_options', value: '["Image"]'}]});
    expect(byKey.variants.type).toBe('list.variant_reference');
    expect(STORY_FIELD_DEFINITIONS.some((field) => field.type.includes('rich_text'))).toBe(false);
  });

  it('creates a public, translatable, publishable metaobject type', () => {
    expect(storyDefinitionInput()).toMatchObject({
      type: 'jeweliette_product_story_section',
      displayNameKey: 'title',
      access: {storefront: 'PUBLIC_READ'},
      capabilities: {translatable: {enabled: true}, publishable: {enabled: true}},
    });
  });

  it('creates an ordered list metafield of at most eight sections, pinned on products', () => {
    expect(storyMetafieldDefinitionInput(DEFINITION_ID)).toMatchObject({
      namespace: 'jeweliette',
      key: 'story_sections',
      ownerType: 'PRODUCT',
      type: 'list.metaobject_reference',
      validations: [
        {name: 'metaobject_definition_id', value: DEFINITION_ID},
        {name: 'list.max', value: '8'},
      ],
      access: {storefront: 'PUBLIC_READ'},
      pin: true,
    });
  });

  it('accepts matching existing definitions and plans to create only what is missing', () => {
    expect(storyDefinitionProblems(existingDefinition(), existingMetafield())).toEqual([]);
    expect(planStorySync(existingDefinition(), existingMetafield())).toEqual({
      createDefinition: false,
      createMetafieldDefinition: false,
    });
    expect(planStorySync(null, null)).toEqual({createDefinition: true, createMetafieldDefinition: true});
    expect(planStorySync(existingDefinition(), null)).toEqual({createDefinition: false, createMetafieldDefinition: true});
  });

  it('reports existing definitions that differ from the model', () => {
    const problems = storyDefinitionProblems(
      existingDefinition({
        storefront: 'NONE',
        translatable: false,
        publishable: false,
        fields: [{key: 'layout', type: 'rich_text_field'}],
      }),
      existingMetafield({type: 'metaobject_reference', storefront: null, validations: []}),
    );
    expect(problems).toEqual(
      expect.arrayContaining([
        'the jeweliette_product_story_section definition has no title field',
        'jeweliette_product_story_section.layout is rich_text_field, expected single_line_text_field',
        'the jeweliette_product_story_section definition has no storefront read access',
        'the jeweliette_product_story_section definition is not translatable',
        'the jeweliette_product_story_section definition has no draft/active status',
        'jeweliette.story_sections is metaobject_reference, expected list.metaobject_reference',
        'jeweliette.story_sections has no storefront read access',
        'jeweliette.story_sections does not reference the jeweliette_product_story_section definition',
      ]),
    );
    expect(storyDefinitionProblems(null, existingMetafield())).toEqual([
      'jeweliette.story_sections exists without the jeweliette_product_story_section definition',
    ]);
  });

  it('asks only for definition scopes (no metaobject entries, files or other data)', () => {
    expect(STORY_SYNC_SCOPES).toEqual([
      'read_metaobject_definitions',
      'write_metaobject_definitions',
      'read_products',
      'write_products',
    ]);
  });
});
