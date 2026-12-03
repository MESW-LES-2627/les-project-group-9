import {describe, expect, it, vi} from 'vitest';
import {loadProductCare} from '~/lib/care/care.server';
import {careProfileNode} from './support/care-fixtures';

const WATCHES = {id: 'gid://shopify/TaxonomyCategory/aa-6-11', name: 'Relógios'};
const RINGS = {id: 'gid://shopify/TaxonomyCategory/aa-6-9', name: 'Rings'};
const fallback = careProfileNode({handle: 'general-care', generalFallback: {value: 'true'}});

function storefront(result: unknown) {
  const query = vi.fn();
  if (result instanceof Error) query.mockRejectedValue(result);
  else query.mockResolvedValue(result);
  return {query};
}

describe('loadProductCare', () => {
  it('uses the approved assigned profile without another query', async () => {
    const shop = storefront({});
    const care = await loadProductCare(shop as never, {
      category: RINGS,
      careProfile: {reference: careProfileNode()},
    });
    expect(care.status).toBe('profile');
    expect(shop.query).not.toHaveBeenCalled();
  });

  it('looks up the fallback in the active language when the product has no approved profile', async () => {
    const shop = storefront({metaobjects: {nodes: [fallback]}});
    const care = await loadProductCare(shop as never, {
      category: RINGS,
      careProfile: {reference: careProfileNode({approved: {value: 'false'}})},
    });
    expect(care).toMatchObject({status: 'fallback', profile: {handle: 'general-care'}});
    const [query, options] = shop.query.mock.calls[0];
    expect(query).toContain('@inContext(country: $country, language: $language)');
    // Hydrogen fills $language/$country from the request locale; never override them.
    expect(options.variables).toEqual({type: 'jeweliette_care_profile', first: 25});
  });

  it('shows the contact message when the fallback lookup fails or returns nothing', async () => {
    for (const result of [new Error('network'), undefined, {}, {metaobjects: {nodes: null}}]) {
      const care = await loadProductCare(storefront(result) as never, {careProfile: null});
      expect(care).toEqual({status: 'contact'});
    }
  });

  it('recognises a watch by its taxonomy id in any language', async () => {
    const care = await loadProductCare(storefront({}) as never, {
      category: WATCHES,
      careProfile: {reference: careProfileNode({waterGuidance: {value: 'Keep it dry.'}})},
    });
    expect(care).toMatchObject({profile: {waterGuidance: ['Keep it dry.']}});
  });

  it('recognises a watch by its English category name when Shopify gives no id', async () => {
    const care = await loadProductCare(storefront({}) as never, {
      category: {id: null, name: ' Watches '},
      careProfile: {reference: careProfileNode({waterGuidance: {value: 'Keep it dry.'}})},
    });
    expect(care).toMatchObject({profile: {waterGuidance: ['Keep it dry.']}});
  });

  it.each([
    ['a ring', RINGS],
    ['a product named like a watch in another category', {...RINGS, name: 'Watches'}],
    ['a product without a category', null],
  ])('hides water guidance for %s', async (_label, category) => {
    const care = await loadProductCare(storefront({}) as never, {
      category,
      careProfile: {reference: careProfileNode({waterGuidance: {value: 'Keep it dry.'}})},
    });
    expect(care).toMatchObject({status: 'profile', profile: {waterGuidance: null}});
  });

  it('shows an assigned general profile as general guidance without another query', async () => {
    const shop = storefront({});
    const care = await loadProductCare(shop as never, {
      category: WATCHES,
      careProfile: {reference: {...fallback, waterGuidance: {value: 'Keep it dry.'}}},
    });
    expect(care).toMatchObject({
      status: 'fallback',
      profile: {handle: 'general-care', waterGuidance: null},
    });
    expect(shop.query).not.toHaveBeenCalled();
  });

  it('reads fallbacks oldest first, so the first approved fallback is stable', async () => {
    const shop = storefront({metaobjects: {nodes: [fallback]}});
    await loadProductCare(shop as never, {careProfile: null});
    expect(shop.query.mock.calls[0][0]).toMatch(/metaobjects\(type: \$type, first: \$first, sortKey: "id"\)/);
  });
});
