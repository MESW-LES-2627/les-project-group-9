import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {describe, expect, it} from 'vitest';
import {
  careDefinitionInput,
  careMetafieldDefinitionInput,
  careProfileCreateInput,
  definitionProblems,
  planCareSync,
  validateAssignments,
  validateProfile,
  validateProfileSet,
  CARE_FIELD_DEFINITIONS,
  type CareProfileDraft,
  type StoreProduct,
} from '~/lib/care/profile-content';
import {CARE_FIELD} from '~/lib/care/model';
import {careDraft} from './support/care-fakes';

const CONTENT = join(__dirname, '../../content/care');

describe('validateProfile', () => {
  it('accepts a complete profile', () => {
    expect(validateProfile(careDraft())).toEqual({ok: true, value: careDraft()});
  });

  it('requires every care topic, a title, a slug handle and review notes', () => {
    const result = validateProfile({
      ...careDraft(),
      handle: 'Not A Slug',
      title: ' ',
      drying: '',
      review_notes: {source_data: [], reviewer_checks: ['x']},
    });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors).toEqual([
      'handle must be a lowercase slug',
      'title is required',
      'drying is required',
      'review_notes needs non-empty source_data and reviewer_checks lists',
    ]);
  });

  it('never accepts a local approval or unknown fields', () => {
    const result = validateProfile({...careDraft(), approved: true, extra: 1});
    expect(!result.ok && result.errors).toEqual([
      expect.stringContaining('approved must not be set locally'),
      'unknown field: extra',
    ]);
  });

  it('keeps materials and water guidance off the general fallback, and requires materials elsewhere', () => {
    const fallback = validateProfile(
      careDraft({general_fallback: true, materials: ['Steel'], watch_water_guidance: 'Keep dry.'}),
    );
    expect(!fallback.ok && fallback.errors).toEqual([
      'a general fallback must not name materials',
      'a general fallback must not give watch water guidance',
    ]);
    const specific = validateProfile(careDraft({materials: []}));
    expect(!specific.ok && specific.errors).toEqual([
      'materials must name every material and component the profile covers',
    ]);
    expect(validateProfile(careDraft({materials: 'Steel' as never})).ok).toBe(false);
    expect(validateProfile(careDraft({watch_water_guidance: 3 as never})).ok).toBe(false);
    expect(validateProfile(careDraft({general_fallback: 'no' as never})).ok).toBe(false);
    expect(validateProfile([]).ok).toBe(false);
  });

  it('rejects duplicate handles and more than one fallback', () => {
    const fallback = careDraft({handle: 'a', general_fallback: true, materials: []});
    expect(validateProfileSet([fallback, {...fallback, handle: 'b'}, careDraft({handle: 'a'})])).toEqual([
      'handle used twice: a',
      'only one general fallback is allowed (a, b)',
    ]);
  });
});

describe('validateAssignments', () => {
  const profiles = [careDraft(), careDraft({handle: 'general-care', general_fallback: true, materials: []})];

  it('accepts one profile per product with a reason', () => {
    const raw = {
      assignments: [{product: 'ring', profile: 'plated-steel', reason: 'materials'}],
      unassigned: [{product: 'necklace', reason: 'unclear'}],
    };
    expect(validateAssignments(raw, profiles)).toEqual({ok: true, value: raw});
  });

  it('rejects unknown profiles, the fallback, duplicates and missing reasons', () => {
    const result = validateAssignments(
      {
        assignments: [
          {product: 'ring', profile: 'missing', reason: 'x'},
          {product: 'ring', profile: 'general-care', reason: ''},
          'oops',
        ],
        unassigned: [{product: 'Bad Handle', reason: 'x'}, 7],
      },
      profiles,
    );
    expect(!result.ok && result.errors).toEqual([
      'assignments[0]: unknown profile missing',
      'assignments[1]: ring is listed more than once',
      'assignments[1]: the general fallback is never assigned; leave the product unassigned',
      'assignments[1]: reason is required',
      'assignments[2]: must be an object',
      'unassigned[0]: product must be a product handle',
      'unassigned[1]: must be an object',
    ]);
    expect(validateAssignments({assignments: []}, profiles).ok).toBe(false);
  });
});

describe('Admin API inputs', () => {
  it('defines a translatable, storefront-readable profile with every model field', () => {
    const input = careDefinitionInput();
    expect(input).toMatchObject({
      type: 'jeweliette_care_profile',
      access: {storefront: 'PUBLIC_READ'},
      capabilities: {translatable: {enabled: true}},
      displayNameKey: 'title',
    });
    expect(input.access).not.toHaveProperty('admin');
    expect(input.fieldDefinitions.map((field) => field.key).sort()).toEqual(Object.values(CARE_FIELD).sort());
  });

  it('defines one product metafield that references the profile definition', () => {
    expect(careMetafieldDefinitionInput('gid://shopify/MetaobjectDefinition/1')).toMatchObject({
      namespace: 'jeweliette',
      key: 'care_profile',
      ownerType: 'PRODUCT',
      type: 'metaobject_reference',
      validations: [{name: 'metaobject_definition_id', value: 'gid://shopify/MetaobjectDefinition/1'}],
      access: {storefront: 'PUBLIC_READ'},
    });
  });

  it('creates profiles unapproved and keeps review notes out of Shopify', () => {
    const input = careProfileCreateInput(careDraft({watch_water_guidance: 'Keep dry.'}));
    const fields = Object.fromEntries(input.fields.map((field) => [field.key, field.value]));
    expect(input.handle).toBe('plated-steel');
    expect(fields.approved).toBe('false');
    expect(fields.general_fallback).toBe('false');
    expect(fields.materials).toBe('["Stainless steel","Gold-plated finish"]');
    expect(fields.watch_water_guidance).toBe('Keep dry.');
    expect(JSON.stringify(input)).not.toContain('Check with the manufacturer');
    expect(careProfileCreateInput(careDraft()).fields.map((f) => f.key)).not.toContain('watch_water_guidance');
  });
});

describe('definitionProblems', () => {
  const definition = {
    id: 'gid://shopify/MetaobjectDefinition/1',
    storefront: 'PUBLIC_READ',
    fields: CARE_FIELD_DEFINITIONS.map(({key, type}) => ({key, type})),
  };
  const metafield = {
    id: 'gid://shopify/MetafieldDefinition/2',
    type: 'metaobject_reference',
    storefront: 'PUBLIC_READ',
    validations: [{name: 'metaobject_definition_id', value: definition.id}],
  };

  it('accepts matching or missing definitions', () => {
    expect(definitionProblems(definition, metafield)).toEqual([]);
    expect(definitionProblems(null, null)).toEqual([]);
    expect(definitionProblems(definition, null)).toEqual([]);
  });

  it('reports every mismatch so nothing is modified', () => {
    expect(
      definitionProblems(
        {...definition, storefront: 'NONE', fields: [{key: 'title', type: 'multi_line_text_field'}]},
        {...metafield, type: 'single_line_text_field', storefront: 'NONE', validations: []},
      ),
    ).toEqual(
      expect.arrayContaining([
        'jeweliette_care_profile.title is multi_line_text_field, expected single_line_text_field',
        'the jeweliette_care_profile definition has no cleaning field',
        'the jeweliette_care_profile definition has no storefront read access',
        'jeweliette.care_profile is single_line_text_field, expected metaobject_reference',
        'jeweliette.care_profile has no storefront read access',
        'jeweliette.care_profile does not reference the jeweliette_care_profile definition',
      ]),
    );
    expect(definitionProblems(null, metafield)).toEqual([
      'jeweliette.care_profile exists without the jeweliette_care_profile definition',
    ]);
  });
});

describe('planCareSync', () => {
  const product = (handle: string, current: StoreProduct['current'] = null): StoreProduct => ({
    id: `gid://shopify/Product/${handle}`,
    handle,
    title: handle,
    current,
  });

  it('creates only what is missing and never overwrites an assignment', () => {
    const profiles = [careDraft(), careDraft({handle: 'watch'})];
    const plan = planCareSync({
      definition: null,
      metafieldDefinition: null,
      profiles,
      existingProfileHandles: new Set(['watch']),
      assignments: {
        assignments: [
          {product: 'ring', profile: 'plated-steel', reason: 'r'},
          {product: 'earrings', profile: 'plated-steel', reason: 'r'},
          {product: 'watch', profile: 'watch', reason: 'r'},
          {product: 'gone', profile: 'watch', reason: 'r'},
        ],
        unassigned: [{product: 'necklace', reason: 'unclear'}, {product: 'gone-too', reason: 'x'}],
      },
      products: [
        product('ring'),
        product('earrings', {profileHandle: 'plated-steel', raw: 'gid://1'}),
        product('watch', {profileHandle: null, raw: 'gid://other'}),
        product('necklace'),
        product('bracelet'),
      ],
    });

    expect(plan.createDefinition && plan.createMetafieldDefinition).toBe(true);
    expect(plan.createProfiles.map((p) => p.handle)).toEqual(['plated-steel']);
    expect(plan.existingProfiles.map((p) => p.handle)).toEqual(['watch']);
    expect(plan.assign.map(({product: p, profile}) => `${p.handle}:${profile}`)).toEqual(['ring:plated-steel']);
    expect(plan.alreadyAssigned.map(({product: p}) => p.handle)).toEqual(['earrings']);
    expect(plan.conflicts).toEqual([{product: product('watch', {profileHandle: null, raw: 'gid://other'}), wanted: 'watch', current: 'gid://other'}]);
    expect(plan.unassigned.map(({product: p}) => p.handle)).toEqual(['necklace']);
    expect(plan.notListed.map((p) => p.handle)).toEqual(['bracelet']);
    expect(plan.missingProducts).toEqual(['gone', 'gone-too']);
  });
});

describe('content/care', () => {
  const files = readdirSync(join(CONTENT, 'profiles')).filter((name) => name.endsWith('.json'));
  const profiles = files.map((file) => {
    const result = validateProfile(JSON.parse(readFileSync(join(CONTENT, 'profiles', file), 'utf8')));
    if (!result.ok) throw new Error(`${file}: ${result.errors.join('; ')}`);
    expect(`${result.value.handle}.json`).toBe(file);
    return result.value;
  });

  it('holds valid profiles with one general fallback', () => {
    expect(profiles.length).toBeGreaterThan(0);
    expect(validateProfileSet(profiles)).toEqual([]);
    expect(profiles.filter((profile: CareProfileDraft) => profile.general_fallback)).toHaveLength(1);
  });

  it('marks every profile as not manufacturer-verified until approved', () => {
    for (const profile of profiles) {
      expect(profile.review_notes.source_data.join(' '), profile.handle).toMatch(/not manufacturer-verified/);
    }
  });

  it('assigns only existing, non-fallback profiles', () => {
    const raw = JSON.parse(readFileSync(join(CONTENT, 'assignments.json'), 'utf8'));
    const result = validateAssignments(raw, profiles);
    expect(result.ok ? [] : result.errors).toEqual([]);
  });
});
