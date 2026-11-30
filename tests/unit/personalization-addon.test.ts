import {describe, expect, it, vi} from 'vitest';
import {
  HIDE_PERSONALIZATION_ADDON_QUERY,
  isEmptyAddonSyncPlan,
  isPersonalizationAddonProduct,
  planPersonalizationAddonSync,
  withoutPersonalizationAddon,
  toAddonSyncLines,
  type AddonSyncLine,
} from '~/lib/personalization-addon';
import {syncPersonalizationAddons} from '~/lib/personalization-addon.server';

const ADDON = 'gid://shopify/ProductVariant/addon';
const engraved = [{key: 'Engraving', value: 'Ana'}];

function line(overrides: Partial<AddonSyncLine> & {id: string}): AddonSyncLine {
  return {
    quantity: 1,
    merchandiseId: 'gid://shopify/ProductVariant/bracelet',
    attributes: null,
    parentId: null,
    addonVariantId: ADDON,
    ...overrides,
  };
}

const charge = (id: string, parentId: string | null, quantity = 1) =>
  line({id, parentId, quantity, merchandiseId: ADDON, addonVariantId: null});

describe('planPersonalizationAddonSync', () => {
  it('adds one charge, with the same quantity, to a personalized piece', () => {
    const plan = planPersonalizationAddonSync([
      line({id: 'piece', quantity: 2, attributes: engraved}),
    ]);

    expect(plan).toEqual({
      add: [{merchandiseId: ADDON, quantity: 2, parent: {lineId: 'piece'}}],
      update: [],
      remove: [],
    });
  });

  it('charges a gem colour choice like an engraving', () => {
    const plan = planPersonalizationAddonSync([
      line({id: 'piece', attributes: [{key: 'Gem color', value: 'Ruby'}]}),
    ]);

    expect(plan.add).toHaveLength(1);
  });

  it('changes nothing when the charge is already right', () => {
    const plan = planPersonalizationAddonSync([
      line({id: 'piece', quantity: 2, attributes: engraved}),
      charge('fee', 'piece', 2),
    ]);

    expect(isEmptyAddonSyncPlan(plan)).toBe(true);
  });

  it('follows the piece quantity', () => {
    const plan = planPersonalizationAddonSync([
      line({id: 'piece', quantity: 3, attributes: engraved}),
      charge('fee', 'piece', 1),
    ]);

    expect(plan.update).toEqual([{id: 'fee', quantity: 3}]);
  });

  it('keeps a single charge per piece', () => {
    const plan = planPersonalizationAddonSync([
      line({id: 'piece', attributes: engraved}),
      charge('fee-1', 'piece'),
      charge('fee-2', 'piece'),
    ]);

    expect(plan.remove).toEqual(['fee-2']);
    expect(plan.add).toEqual([]);
  });

  it('never charges a piece without personalization', () => {
    const plan = planPersonalizationAddonSync([
      line({id: 'plain'}),
      charge('fee', 'plain'),
      charge('loose', null),
    ]);

    expect(plan.add).toEqual([]);
    expect(plan.remove.sort()).toEqual(['fee', 'loose']);
  });

  it('does nothing for products without a charge', () => {
    const plan = planPersonalizationAddonSync([
      line({id: 'piece', attributes: engraved, addonVariantId: null}),
    ]);

    expect(isEmptyAddonSyncPlan(plan)).toBe(true);
  });

  it('leaves other attached lines alone', () => {
    const plan = planPersonalizationAddonSync([
      line({id: 'piece', attributes: engraved}),
      charge('fee', 'piece'),
      line({
        id: 'gift-wrap',
        parentId: 'piece',
        merchandiseId: 'gid://shopify/ProductVariant/wrap',
        addonVariantId: null,
      }),
    ]);

    expect(isEmptyAddonSyncPlan(plan)).toBe(true);
  });
});

describe('toAddonSyncLines', () => {
  it('reads the charge from the product and the parent from the relationship', () => {
    const [piece, fee] = toAddonSyncLines([
      {
        id: 'piece',
        quantity: 1,
        attributes: engraved,
        merchandise: {
          id: 'variant',
          product: {
            customizable: {value: 'true'},
            engravingMaxLength: {value: '10'},
            personalizationAddon: {
              reference: {
                id: ADDON,
                availableForSale: true,
                price: {amount: '10.0', currencyCode: 'EUR'},
              },
            },
          },
        },
        parentRelationship: null,
      },
      {
        id: 'fee',
        quantity: 1,
        merchandise: {id: ADDON, product: {}},
        parentRelationship: {parent: {id: 'piece'}},
      },
    ]);

    expect(piece).toMatchObject({addonVariantId: ADDON, parentId: null});
    expect(fee).toMatchObject({addonVariantId: null, parentId: 'piece'});
  });
});

describe('syncPersonalizationAddons', () => {
  const product = {
    customizable: {value: 'true'},
    engravingMaxLength: {value: '10'},
    personalizationAddon: {
      reference: {
        id: ADDON,
        availableForSale: true,
        price: {amount: '10.0', currencyCode: 'EUR'},
      },
    },
  };

  function result(lines: unknown[]) {
    return {cart: {id: 'cart', lines: {nodes: lines}}, errors: []} as never;
  }

  /** A cart whose full read (`get`) returns `lines`; mutations answer `after`. */
  function fakeCart(lines: unknown[] = []) {
    const after = result([]);
    return {
      get: vi.fn().mockResolvedValue({id: 'cart', lines: {nodes: lines}}),
      addLines: vi.fn().mockResolvedValue(after),
      updateLines: vi.fn().mockResolvedValue(after),
      removeLines: vi.fn().mockResolvedValue(after),
      after,
    };
  }

  /** What a mutation returns: Hydrogen's short fragment, without lines. */
  const mutation = {cart: {id: 'cart', totalQuantity: 2}, errors: []} as never;

  it('reads the full cart and adds the missing charge as a child of the personalized line', async () => {
    const cart = fakeCart([
      {
        id: 'piece',
        quantity: 2,
        attributes: engraved,
        merchandise: {id: 'variant', product},
        parentRelationship: null,
      },
    ]);
    const synced = await syncPersonalizationAddons(cart as never, mutation);

    expect(cart.get).toHaveBeenCalledTimes(1);
    expect(cart.addLines).toHaveBeenCalledWith([
      {merchandiseId: ADDON, quantity: 2, parent: {lineId: 'piece'}},
    ]);
    expect(cart.updateLines).not.toHaveBeenCalled();
    expect(cart.removeLines).not.toHaveBeenCalled();
    expect(synced).toBe(cart.after);
  });

  it('returns the result untouched when nothing changes or the change failed', async () => {
    const cart = fakeCart();
    const failed = {cart: null, errors: [{message: 'x'}]} as never;

    expect(await syncPersonalizationAddons(cart as never, mutation)).toBe(
      mutation,
    );
    expect(await syncPersonalizationAddons(cart as never, failed)).toBe(failed);
    expect(cart.get).toHaveBeenCalledTimes(1);
    expect(cart.addLines).not.toHaveBeenCalled();
  });
});

describe('hiding the personalization charge product', () => {
  it('recognises the charge product by its tag, ignoring case and spaces', () => {
    expect(isPersonalizationAddonProduct({tags: ['service', ' Personalization-Addon ']})).toBe(true);
    expect(isPersonalizationAddonProduct({tags: ['gold']})).toBe(false);
    expect(isPersonalizationAddonProduct({tags: null})).toBe(false);
    expect(isPersonalizationAddonProduct({})).toBe(false);
  });

  it('drops only the charge product from a list, keeping the order', () => {
    const ring = {id: 'ring', tags: ['gold']};
    const charge = {id: 'charge', tags: ['personalization-addon']};
    const hoops = {id: 'hoops', tags: null};

    expect(withoutPersonalizationAddon([ring, charge, hoops])).toEqual([ring, hoops]);
  });

  it('builds the products query filter from the same tag', () => {
    expect(HIDE_PERSONALIZATION_ADDON_QUERY).toBe('tag_not:personalization-addon');
  });
});
