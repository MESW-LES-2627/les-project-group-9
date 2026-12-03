import {describe, expect, it} from 'vitest';
import {
  JEWELIETTE_CARE_PROFILE_FRAGMENT,
  parseApprovedProfile,
  parseTextList,
  resolveProductCare,
  toParagraphs,
} from '~/lib/care/care';
import {CARE_FIELD, CARE_PROFILE_TYPE} from '~/lib/care/model';
import {careProfileNode} from './support/care-fixtures';

describe('care profile parsing', () => {
  it('keeps an approved profile with its topics in display order', () => {
    const profile = parseApprovedProfile(careProfileNode());
    expect(profile?.handle).toBe('plated-steel');
    expect(profile?.sections.map((section) => section.key)).toEqual([
      'usagePrecautions',
      'cleaning',
      'drying',
      'storage',
      'longTermMaintenance',
    ]);
    expect(profile?.sections[1]).toEqual({
      key: 'cleaning',
      paragraphs: ['Wipe with a soft, dry cloth.', 'Do not soak.'],
    });
  });

  it('ignores unapproved, unset, wrong-type and empty profiles', () => {
    expect(parseApprovedProfile(careProfileNode({approved: {value: 'false'}}))).toBeNull();
    expect(parseApprovedProfile(careProfileNode({approved: null}))).toBeNull();
    expect(parseApprovedProfile(careProfileNode({approved: {value: 'TRUE'}}))).toBeNull();
    expect(parseApprovedProfile(careProfileNode({type: 'other_type'}))).toBeNull();
    expect(parseApprovedProfile(careProfileNode({handle: null}))).toBeNull();
    expect(parseApprovedProfile(null)).toBeNull();
    expect(
      parseApprovedProfile(
        careProfileNode({
          usagePrecautions: null,
          cleaning: {value: '  '},
          drying: null,
          storage: null,
          longTermMaintenance: null,
        }),
      ),
    ).toBeNull();
  });

  it('omits a topic Shopify returns empty and keeps the text it returns (missing translation)', () => {
    // A PT request for an untranslated profile returns the English text; an
    // empty field in every language is simply not shown.
    const profile = parseApprovedProfile(careProfileNode({drying: {value: ''}}));
    expect(profile?.sections.map((section) => section.key)).not.toContain('drying');
    expect(profile?.sections[0].paragraphs).toEqual(['Remove before swimming.']);
  });

  it('reads paragraphs and material lists defensively', () => {
    expect(toParagraphs(' a \r\n\n b ')).toEqual(['a', 'b']);
    expect(toParagraphs(null)).toEqual([]);
    expect(parseTextList('["Steel", " Steel ", "", 3, "Pearl"]')).toEqual(['Steel', 'Pearl']);
    expect(parseTextList('not json')).toEqual([]);
    expect(parseTextList('{"a": 1}')).toEqual([]);
    expect(parseTextList(undefined)).toEqual([]);
  });

  it('selects every field the model defines, under the keys the parser reads', () => {
    for (const key of Object.values(CARE_FIELD)) {
      if (key === CARE_FIELD.title) continue; // admin label, not displayed
      expect(JEWELIETTE_CARE_PROFILE_FRAGMENT).toContain(`field(key: "${key}")`);
    }
    expect(CARE_PROFILE_TYPE).toBe('jeweliette_care_profile');
  });
});

describe('resolveProductCare', () => {
  const fallback = careProfileNode({
    handle: 'general-care',
    generalFallback: {value: 'true'},
    materials: null,
    waterGuidance: {value: 'Keep dry.'},
  });

  it('shows the approved assigned profile and never looks at fallbacks', () => {
    const care = resolveProductCare({assigned: careProfileNode(), fallbacks: [fallback], isWatch: false});
    expect(care.status).toBe('profile');
    expect(care.status === 'profile' && care.profile.handle).toBe('plated-steel');
  });

  it('shows one multi-material profile for the complete product, with its materials', () => {
    const care = resolveProductCare({
      assigned: careProfileNode({
        materials: {value: '["Stainless steel","Gold-plated finish","Mother-of-pearl"]'},
      }),
      isWatch: false,
    });
    expect(care).toMatchObject({
      status: 'profile',
      profile: {materials: ['Stainless steel', 'Gold-plated finish', 'Mother-of-pearl']},
    });
  });

  it('never shows an unapproved profile: falls back to an approved general profile', () => {
    const care = resolveProductCare({
      assigned: careProfileNode({approved: {value: 'false'}}),
      fallbacks: [fallback],
      isWatch: false,
    });
    expect(care).toMatchObject({status: 'fallback', profile: {handle: 'general-care'}});
  });

  it('asks the shopper to contact the store without an approved profile or fallback', () => {
    expect(resolveProductCare({assigned: null, isWatch: false})).toEqual({status: 'contact'});
    expect(
      resolveProductCare({
        assigned: undefined,
        fallbacks: [{...fallback, approved: {value: 'false'}}, careProfileNode()],
        isWatch: false,
      }),
    ).toEqual({status: 'contact'});
  });

  it('uses the first approved fallback in the order given', () => {
    const second = careProfileNode({handle: 'second', generalFallback: {value: 'true'}});
    const care = resolveProductCare({
      assigned: null,
      fallbacks: [null, {...fallback, approved: {value: 'false'}}, second, fallback],
      isWatch: false,
    });
    expect(care).toMatchObject({status: 'fallback', profile: {handle: 'second'}});
  });

  it('treats an assigned general fallback as general guidance', () => {
    const care = resolveProductCare({assigned: fallback, isWatch: true});
    expect(care).toMatchObject({status: 'fallback', profile: {waterGuidance: null}});
  });

  it('shows water guidance for a watch only from its approved profile', () => {
    const watch = careProfileNode({waterGuidance: {value: 'No rating confirmed.\nKeep it dry.'}});
    expect(resolveProductCare({assigned: watch, isWatch: true})).toMatchObject({
      status: 'profile',
      profile: {waterGuidance: ['No rating confirmed.', 'Keep it dry.']},
    });
    // Watch without guidance: nothing is assumed.
    expect(resolveProductCare({assigned: careProfileNode(), isWatch: true})).toMatchObject({
      profile: {waterGuidance: null},
    });
    // Not a watch, or only a fallback: never shown.
    expect(resolveProductCare({assigned: watch, isWatch: false})).toMatchObject({
      profile: {waterGuidance: null},
    });
    expect(resolveProductCare({assigned: null, fallbacks: [fallback], isWatch: true})).toMatchObject({
      status: 'fallback',
      profile: {waterGuidance: null},
    });
  });
});
