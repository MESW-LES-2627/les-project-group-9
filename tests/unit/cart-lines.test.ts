import {describe, expect, it} from 'vitest';
import {
  cartItemCount,
  isChildCartLine,
  splitChildLines,
} from '~/lib/cart-lines';

const piece = {quantity: 2, parentRelationship: null};
const charge = {quantity: 2, parentRelationship: {parent: {id: 'piece'}}};

describe('isChildCartLine', () => {
  it('is true only for a line attached to a parent', () => {
    expect(isChildCartLine(charge)).toBe(true);
    expect(isChildCartLine(piece)).toBe(false);
    expect(isChildCartLine({quantity: 1})).toBe(false);
  });
});

describe('cartItemCount', () => {
  it('counts pieces, not the charges attached to them', () => {
    expect(cartItemCount({totalQuantity: 4, lines: {nodes: [piece, charge]}})).toBe(
      2,
    );
  });

  it('falls back to the total quantity without lines', () => {
    expect(cartItemCount({totalQuantity: 3})).toBe(3);
    expect(cartItemCount(null)).toBe(0);
  });
});

describe('splitChildLines', () => {
  it('separates attached charges from other child lines', () => {
    const component = {quantity: 1};
    expect(splitChildLines([charge, component])).toEqual({
      attached: [charge],
      nested: [component],
    });
  });

  it('returns empty groups without children', () => {
    expect(splitChildLines(undefined)).toEqual({attached: [], nested: []});
  });
});
