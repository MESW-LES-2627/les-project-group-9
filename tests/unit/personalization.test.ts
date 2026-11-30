import {describe, expect, it} from 'vitest';
import {
  personalizedPiecePrice,
  totalPersonalizationPrice,
  type PersonalizationGroup,
} from '~/lib/personalization';

const group = (
  id: string,
  amount: string | null,
): PersonalizationGroup => ({
  kind: 'engraving',
  id,
  label: id,
  optional: true,
  summary: '',
  errorSummary: null,
  priceDelta: amount ? {amount, currencyCode: 'EUR'} : null,
  error: null,
  maxLength: 20,
  value: '',
});

describe('totalPersonalizationPrice', () => {
  it('returns null when every group is included', () => {
    expect(totalPersonalizationPrice([group('a', null), group('b', null)])).toBeNull();
  });

  it('adds the priced groups in cents', () => {
    expect(
      totalPersonalizationPrice([
        group('a', '35.00'),
        group('b', '15.50'),
        group('c', null),
      ]),
    ).toEqual({amount: '50.50', currencyCode: 'EUR'});
  });

  it('returns null when priced groups use different currencies', () => {
    const usd = group('b', '10.00');
    usd.priceDelta = {amount: '10.00', currencyCode: 'USD'};

    expect(totalPersonalizationPrice([group('a', '35.00'), usd])).toBeNull();
  });
});

describe('personalizedPiecePrice', () => {
  const eur = (amount: string) => ({amount, currencyCode: 'EUR'});

  it('adds the personalization charge to the piece price', () => {
    expect(personalizedPiecePrice(eur('55.0'), eur('10.0'))).toEqual(
      eur('65.00'),
    );
    expect(personalizedPiecePrice(eur('0.1'), eur('0.2'))).toEqual(eur('0.30'));
  });

  it('keeps the piece price when personalization is free', () => {
    expect(personalizedPiecePrice(eur('55.0'), null)).toEqual(eur('55.0'));
  });

  it('returns null without a piece price or with mixed currencies', () => {
    expect(personalizedPiecePrice(null, eur('10.0'))).toBeNull();
    expect(
      personalizedPiecePrice(eur('55.0'), {amount: '10.0', currencyCode: 'USD'}),
    ).toBeNull();
  });
});
