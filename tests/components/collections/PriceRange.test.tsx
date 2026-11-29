import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';
import {PriceRange} from '~/components/collections/PriceRange';
import {createTranslator} from '~/lib/i18n';

const t = createTranslator('en');

function values(price: unknown) {
  return [{input: JSON.stringify({price})}];
}

function renderRange(
  props: Partial<React.ComponentProps<typeof PriceRange>> = {},
) {
  render(
    <form>
      <PriceRange
        values={values({min: 10.4, max: 99.2})}
        priceMin=""
        priceMax=""
        {...props}
      />
    </form>,
  );
}

const minField = () => screen.getByRole('spinbutton', {name: t('price.min')});
const maxField = () => screen.getByRole('spinbutton', {name: t('price.max')});
const apply = () => screen.getByRole('button', {name: t('price.apply')});

describe('PriceRange', () => {
  it.each([
    ['no filter values', []],
    ['an invalid filter input', [{input: '{not json'}]],
    ['a maximum not above the minimum', values({min: 50, max: 50})],
    ['a missing maximum', values({min: 5})],
  ])('shows a message for %s', (_label, input) => {
    renderRange({values: input});
    expect(screen.getByText(t('price.noRange'))).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('rounds the bounds outwards and starts with the full range', () => {
    renderRange({currencyCode: 'EUR'});

    expect(screen.getByText('EUR')).toBeInTheDocument();
    expect(minField()).toHaveValue(10);
    expect(maxField()).toHaveValue(100);
    expect(minField()).toHaveAttribute('min', '10');
    expect(maxField()).toHaveAttribute('max', '100');
    expect(screen.getByRole('slider', {name: t('price.minLabel')})).toHaveValue('10');
    expect(screen.getByRole('slider', {name: t('price.maxLabel')})).toHaveValue('100');
    expect(apply()).toBeEnabled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('widens the range to include the prices already in the URL', () => {
    renderRange({priceMin: '5', priceMax: '150'});

    expect(minField()).toHaveValue(5);
    expect(maxField()).toHaveValue(150);
    expect(minField()).toHaveAttribute('min', '5');
    expect(maxField()).toHaveAttribute('max', '150');
  });

  it('disables apply and explains when the typed range is invalid', async () => {
    const user = userEvent.setup();
    renderRange();

    await user.clear(minField());
    await user.type(minField(), '80');
    await user.clear(maxField());
    await user.type(maxField(), '20');

    expect(screen.getByRole('status')).toHaveTextContent(t('price.invalid'));
    expect(apply()).toBeDisabled();

    await user.clear(maxField());
    expect(apply()).toBeDisabled();

    await user.type(maxField(), '90');
    expect(apply()).toBeEnabled();
    expect(screen.getByRole('slider', {name: t('price.maxLabel')})).toHaveValue('90');
  });

  it('keeps the sliders from crossing each other', () => {
    renderRange({priceMin: '30', priceMax: '60'});
    const low = screen.getByRole('slider', {name: t('price.minLabel')});
    const high = screen.getByRole('slider', {name: t('price.maxLabel')});

    fireEvent.change(low, {target: {value: '80'}});
    expect(minField()).toHaveValue(60);

    fireEvent.change(high, {target: {value: '20'}});
    expect(maxField()).toHaveValue(60);

    fireEvent.change(high, {target: {value: '95'}});
    expect(maxField()).toHaveValue(95);
    fireEvent.change(low, {target: {value: '15'}});
    expect(minField()).toHaveValue(15);
  });
});
