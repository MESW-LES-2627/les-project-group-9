import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {MappedProductOptions} from '@shopify/hydrogen';
import type {ProductFragment} from 'storefrontapi.generated';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  open: vi.fn(),
  requestSubmit: vi.fn(),
  useAllergenMatches: vi.fn(),
  cartInputs: vi.fn(),
  fetcherState: 'idle',
}));

vi.mock('react-router', () => ({
  useNavigate: () => mocks.navigate,
  useFetcher: () => ({state: mocks.fetcherState}),
  Link: ({
    children,
    ...props
  }: React.PropsWithChildren<
    React.AnchorHTMLAttributes<HTMLAnchorElement>
  >) => <a {...props}>{children}</a>,
}));

vi.mock('~/components/layout/Aside', () => ({
  useAside: () => ({open: mocks.open}),
}));

vi.mock('~/lib/profile/useAllergenMatches', () => ({
  useAllergenMatches: mocks.useAllergenMatches,
}));

const profile = vi.hoisted(() => ({useProfile: vi.fn()}));

vi.mock('~/lib/profile/ProfileProvider', () => ({
  useProfile: profile.useProfile,
}));

vi.mock('@shopify/hydrogen', () => {
  const CartForm = Object.assign(
    ({
      children,
      inputs,
      fetcherKey,
    }: {
      children:
        | React.ReactNode
        | ((fetcher: {state: string}) => React.ReactNode);
      inputs: unknown;
      fetcherKey?: string;
    }) => {
      mocks.cartInputs(inputs, fetcherKey);
      return (
        <form onSubmit={(event) => event.preventDefault()}>
          {typeof children === 'function'
            ? children({state: 'idle'})
            : children}
        </form>
      );
    },
    {ACTIONS: {LinesAdd: 'LinesAdd'}},
  );

  return {CartForm};
});

import {ProductForm} from '~/components/product/ProductForm';

const productOptions = [
  {
    name: 'Color',
    optionValues: [
      {
        name: 'Gold',
        handle: 'ring',
        variantUriQuery: 'Color=Gold',
        selected: true,
        available: true,
        exists: true,
        isDifferentProduct: false,
        swatch: {color: '#d4af37'},
      },
      {
        name: 'Silver',
        handle: 'ring',
        variantUriQuery: 'Color=Silver',
        selected: false,
        available: true,
        exists: true,
        isDifferentProduct: false,
        swatch: {color: '#c0c0c0'},
      },
    ],
  },
] as MappedProductOptions[];

const selectedVariant = {
  id: 'variant-gold',
  availableForSale: true,
  price: {amount: '55.0', currencyCode: 'EUR'},
} as ProductFragment['selectedOrFirstAvailableVariant'];

const nickelAllergens = {value: '["nickel"]'};

function renderForm(allergens?: {value: string} | null) {
  return render(
    <ProductForm
      allergens={allergens}
      productOptions={productOptions}
      selectedVariant={selectedVariant}
    />,
  );
}

beforeEach(() => {
  mocks.navigate.mockReset();
  mocks.open.mockReset();
  mocks.requestSubmit.mockReset();
  mocks.cartInputs.mockReset();
  mocks.fetcherState = 'idle';
  mocks.useAllergenMatches.mockReset();
  mocks.useAllergenMatches.mockReturnValue({matches: [], loading: false});

  Object.defineProperty(HTMLFormElement.prototype, 'requestSubmit', {
    configurable: true,
    value: mocks.requestSubmit,
  });
});

describe('ProductForm swatches', () => {
  it('navigates to the selected color variant when a swatch is clicked', () => {
    renderForm();

    screen.getByRole('button', {name: 'Silver'}).click();

    expect(mocks.navigate).toHaveBeenCalledWith('?Color=Silver', {
      replace: true,
      preventScrollReset: true,
    });
  });

  it('does not navigate when the already selected swatch is clicked', () => {
    renderForm();

    screen.getByRole('button', {name: 'Gold'}).click();

    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('marks the selected color swatch as pressed', () => {
    renderForm();

    expect(screen.getByRole('button', {name: 'Gold'})).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', {name: 'Silver'})).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('paints each swatch with the color coming from the option', () => {
    renderForm();

    expect(screen.getByRole('button', {name: 'Gold'})).toHaveStyle({
      backgroundColor: '#d4af37',
    });
    expect(screen.getByRole('button', {name: 'Silver'})).toHaveStyle({
      backgroundColor: '#c0c0c0',
    });
  });

  it('uses the swatch image as the background when the option provides one', () => {
    const optionsWithImage = [
      {
        name: 'Color',
        optionValues: [
          {
            name: 'Gold',
            handle: 'ring',
            variantUriQuery: 'Color=Gold',
            selected: true,
            available: true,
            exists: true,
            isDifferentProduct: false,
            swatch: {color: '#d4af37'},
          },
          {
            name: 'Silver',
            handle: 'ring',
            variantUriQuery: 'Color=Silver',
            selected: false,
            available: true,
            exists: true,
            isDifferentProduct: false,
            swatch: {
              color: '#c0c0c0',
              image: {previewImage: {url: '/silver.jpg'}},
            },
          },
        ],
      },
    ] as MappedProductOptions[];

    render(
      <ProductForm
        productOptions={optionsWithImage}
        selectedVariant={selectedVariant}
      />,
    );

    expect(screen.getByRole('button', {name: 'Silver'})).toHaveStyle({
      backgroundImage: 'url(/silver.jpg)',
    });
  });
});

describe('ProductForm single-value options', () => {
  function singleValue(name: string, value: string) {
    return [
      {
        name,
        optionValues: [
          {
            name: value,
            handle: 'bracelet',
            variantUriQuery: `${name}=${value}`,
            selected: true,
            available: true,
            exists: true,
            isDifferentProduct: false,
            swatch: {color: '#d4af37'},
          },
        ],
      },
    ] as MappedProductOptions[];
  }

  it('shows the only colour as a selected swatch with its name', () => {
    render(
      <ProductForm
        productOptions={singleValue('Cor', 'Gold')}
        selectedVariant={selectedVariant}
      />,
    );

    expect(screen.getByText('Cor')).toBeInTheDocument();
    expect(screen.getByText('Gold')).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Gold'})).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('does not navigate when the only colour is clicked', async () => {
    render(
      <ProductForm
        productOptions={singleValue('Color', 'Gold')}
        selectedVariant={selectedVariant}
      />,
    );

    await userEvent.click(screen.getByRole('button', {name: 'Gold'}));

    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('still hides a single-value option that is not a colour', () => {
    render(
      <ProductForm
        productOptions={singleValue('Size', 'M')}
        selectedVariant={selectedVariant}
      />,
    );

    expect(screen.queryByText('Size')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'M'})).not.toBeInTheDocument();
  });
});

describe('ProductForm allergen guard', () => {
  it('warns before adding a matching allergen and can be cancelled', async () => {
    const user = userEvent.setup();
    mocks.useAllergenMatches.mockReturnValue({
      matches: ['nickel'],
      loading: false,
    });

    renderForm(nickelAllergens);

    await user.click(screen.getByRole('button', {name: 'Add to bag'}));

    const dialog = screen.getByRole('dialog');

    expect(dialog).toHaveTextContent(/contains Nickel/i);
    expect(dialog.closest('form')).toBeNull();
    expect(dialog).toHaveFocus();
    expect(mocks.open).not.toHaveBeenCalled();
    expect(mocks.requestSubmit).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', {name: 'Cancel'}));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mocks.requestSubmit).not.toHaveBeenCalled();
  });

  it('adds the item after the shopper confirms the warning', async () => {
    const user = userEvent.setup();
    mocks.useAllergenMatches.mockReturnValue({
      matches: ['nickel'],
      loading: false,
    });

    renderForm(nickelAllergens);

    await user.click(screen.getByRole('button', {name: 'Add to bag'}));
    await user.click(screen.getByRole('button', {name: 'Yes, add to bag'}));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mocks.requestSubmit).toHaveBeenCalledTimes(1);
    expect(mocks.open).toHaveBeenCalledWith('cart');
  });

  it('adds immediately when nothing matches the shopper allergies', async () => {
    const user = userEvent.setup();

    renderForm(nickelAllergens);

    await user.click(screen.getByRole('button', {name: 'Add to bag'}));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mocks.open).toHaveBeenCalledWith('cart');
    expect(mocks.requestSubmit).not.toHaveBeenCalled();
  });

  it('waits for the profile before allowing add to bag', () => {
    mocks.useAllergenMatches.mockReturnValue({matches: [], loading: true});

    renderForm(nickelAllergens);

    expect(screen.getByRole('button', {name: 'Add to bag'})).toBeDisabled();
  });
});

describe('ring size helper', () => {
  const sizeOptions = [
    {
      name: 'Size',
      optionValues: [
        {
          name: '6',
          handle: 'ring',
          variantUriQuery: 'Size=6',
          selected: true,
          available: true,
          exists: true,
          isDifferentProduct: false,
        },
        {
          name: '7',
          handle: 'ring',
          variantUriQuery: 'Size=7',
          selected: false,
          available: true,
          exists: true,
          isDifferentProduct: false,
        },
      ],
    },
  ] as MappedProductOptions[];

  beforeEach(() => {
    profile.useProfile.mockReturnValue({
      status: 'ready',
      isLoggedIn: true,
      preferences: null,
    });
  });

  it('shows the helper on a ring product with a Size option', () => {
    render(
      <ProductForm
        productOptions={sizeOptions}
        selectedVariant={selectedVariant}
        isRing
      />,
    );

    expect(screen.getByRole('button', {name: 'Measurement Guide'})).toBeInTheDocument();
  });

  it('shows the helper when Shopify localizes the Size option name', () => {
    const localizedOptions = [
      {...sizeOptions[0], name: 'Tamanho'},
    ] as MappedProductOptions[];

    render(
      <ProductForm
        productOptions={localizedOptions}
        selectedVariant={selectedVariant}
        isRing
      />,
    );

    expect(screen.getByRole('button', {name: 'Measurement Guide'})).toBeInTheDocument();
  });

  it('hides the helper on products that are not rings', () => {
    render(
      <ProductForm
        productOptions={sizeOptions}
        selectedVariant={selectedVariant}
      />,
    );

    expect(
      screen.queryByRole('button', {name: 'Measurement Guide'}),
    ).not.toBeInTheDocument();
  });

  it('hides the helper on a ring product without a Size option', () => {
    render(
      <ProductForm
        productOptions={productOptions}
        selectedVariant={selectedVariant}
        isRing
      />,
    );

    expect(
      screen.queryByRole('button', {name: 'Measurement Guide'}),
    ).not.toBeInTheDocument();
  });
});

it('uses the swatch image as the background when the option provides one', () => {
  const optionsWithImage = [
    {
      name: 'Color',
      optionValues: [
        {
          name: 'Gold',
          handle: 'ring',
          variantUriQuery: 'Color=Gold',
          selected: true,
          available: true,
          exists: true,
          isDifferentProduct: false,
          swatch: {color: '#d4af37'},
        },
        {
          name: 'Silver',
          handle: 'ring',
          variantUriQuery: 'Color=Silver',
          selected: false,
          available: true,
          exists: true,
          isDifferentProduct: false,
          swatch: {
            color: '#c0c0c0',
            image: {previewImage: {url: '/silver.jpg'}},
          },
        },
      ],
    },
  ] as MappedProductOptions[];

  render(
    <ProductForm
      productOptions={optionsWithImage}
      selectedVariant={selectedVariant}
    />,
  );

  expect(screen.getByRole('button', {name: 'Silver'})).toHaveStyle({
    backgroundImage: 'url(/silver.jpg)',
  });
});

describe('ProductForm customization', () => {
  const customization = {
    gemColors: [
      {value: 'ruby', label: 'Ruby'},
      {value: 'sapphire', label: 'Sapphire'},
    ],
    engravingMaxLength: 10,
  };

  type Line = {merchandiseId: string; attributes?: unknown};

  /** Last lines rendered by the plain form or by the personalized (keyed) form. */
  function lastLine(personalized = false) {
    const calls = mocks.cartInputs.mock.calls.filter(
      ([, key]) => Boolean(key) === personalized,
    );
    const inputs = calls[calls.length - 1]?.[0] as {lines: Line[]};
    return inputs.lines[0];
  }

  function renderCustomizable(allergens?: {value: string}) {
    return render(
      <ProductForm
        allergens={allergens}
        productOptions={productOptions}
        selectedVariant={selectedVariant}
        customization={customization}
      />,
    );
  }

  async function openPersonalize() {
    await userEvent.click(screen.getByRole('button', {name: 'Personalize'}));
    return screen.getByRole('dialog', {name: 'Personalize'});
  }

  it('adds no attributes to a product that is not customizable', () => {
    renderForm();

    expect(
      screen.queryByRole('button', {name: 'Personalize'}),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Engraving')).not.toBeInTheDocument();
    expect(lastLine()).not.toHaveProperty('attributes');
  });

  it('shows Personalize next to add to bag, in one row, and no choices on the page', () => {
    renderCustomizable();

    const add = screen.getByRole('button', {name: 'Add to bag'});
    const personalize = screen.getByRole('button', {name: 'Personalize'});
    const row = add.closest('[data-product-actions]');

    expect(row).not.toBeNull();
    expect(row).toContainElement(personalize);
    expect(
      add.compareDocumentPosition(personalize) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(personalize).toHaveAttribute('aria-haspopup', 'dialog');
    expect(screen.queryByLabelText('Engraving')).not.toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('offers Personalize for a product with gem colours only', async () => {
    render(
      <ProductForm
        productOptions={productOptions}
        selectedVariant={selectedVariant}
        customization={{...customization, engravingMaxLength: null}}
      />,
    );

    const dialog = await openPersonalize();

    expect(within(dialog).getAllByRole('radio')).toHaveLength(2);
    expect(within(dialog).queryByLabelText('Engraving')).not.toBeInTheDocument();
  });

  it('sends no customization from add to bag; the dialog sends gem colour and engraving', async () => {
    renderCustomizable();

    expect(lastLine()).not.toHaveProperty('attributes');

    const dialog = await openPersonalize();
    await userEvent.click(within(dialog).getByRole('radio', {name: 'Sapphire'}));
    await userEvent.type(screen.getByLabelText('Engraving'), ' Ana ');

    expect(lastLine()).not.toHaveProperty('attributes');
    expect(lastLine(true)).toMatchObject({
      merchandiseId: 'variant-gold',
      attributes: [
        {key: 'Gem color', value: 'Sapphire'},
        {key: 'Engraving', value: 'Ana'},
      ],
    });
  });

  it('adds the personalized piece from the dialog and opens the bag', async () => {
    renderCustomizable();

    await openPersonalize();
    await userEvent.type(screen.getByLabelText('Engraving'), 'Ana');
    await userEvent.click(
      screen.getByRole('button', {name: /Add personalized piece · €55\.00/}),
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mocks.open).toHaveBeenCalledWith('cart');
  });

  it('keeps the engraving draft when the dialog is closed and reopened', async () => {
    renderCustomizable();

    const dialog = await openPersonalize();
    await userEvent.type(screen.getByLabelText('Engraving'), 'Ana');
    await userEvent.click(
      within(dialog).getByRole('button', {name: 'Close dialog'}),
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await openPersonalize();
    expect(screen.getByLabelText('Engraving')).toHaveValue('Ana');
  });

  it('shows the allergen warning on its own after the dialog closes', async () => {
    mocks.useAllergenMatches.mockReturnValue({
      matches: ['nickel'],
      loading: false,
    });
    renderCustomizable(nickelAllergens);

    await openPersonalize();
    await userEvent.type(screen.getByLabelText('Engraving'), 'Ana');
    await userEvent.click(
      screen.getByRole('button', {name: /Add personalized piece/}),
    );

    const dialogs = screen.getAllByRole('dialog');
    expect(dialogs).toHaveLength(1);
    expect(dialogs[0]).toHaveTextContent(/contains Nickel/i);
    expect(mocks.open).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', {name: 'Yes, add to bag'}));

    expect(mocks.requestSubmit).toHaveBeenCalledTimes(1);
    expect(mocks.open).toHaveBeenCalledWith('cart');
  });

  it('blocks the dialog button, not add to bag, while the engraving is invalid', async () => {
    renderCustomizable();

    await openPersonalize();
    await userEvent.type(screen.getByLabelText('Engraving'), 'Anabel Maria');

    expect(
      screen.getByText('Engraving can be up to 10 characters.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: /Add personalized piece/}),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', {name: 'Add to bag', hidden: true}),
    ).toBeEnabled();
  });

  it('disables the dialog button while the personalized piece is being added', async () => {
    mocks.fetcherState = 'submitting';
    renderCustomizable();

    await openPersonalize();

    expect(screen.getByRole('button', {name: /Adding/})).toBeDisabled();
  });

  it('offers the colour variants in the dialog and switches the variant from there', async () => {
    renderCustomizable();

    const dialog = await openPersonalize();
    const colors = within(dialog).getByRole('group', {name: /Color/});

    expect(within(colors).getByRole('button', {name: 'Gold'})).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await userEvent.click(within(colors).getByRole('button', {name: 'Silver'}));

    expect(mocks.navigate).toHaveBeenCalledWith('?Color=Silver', {
      replace: true,
      preventScrollReset: true,
    });
    expect(screen.getByRole('dialog', {name: 'Personalize'})).toBeInTheDocument();
  });

  it('shows no colour choice in the dialog for a single-colour product', async () => {
    render(
      <ProductForm
        productOptions={[{...productOptions[0], optionValues: [productOptions[0].optionValues[0]]}]}
        selectedVariant={selectedVariant}
        customization={customization}
      />,
    );

    const dialog = await openPersonalize();

    expect(
      within(dialog).queryByRole('group', {name: /Color/}),
    ).not.toBeInTheDocument();
  });

  describe('personalization charge (US-028)', () => {
    const addon = {
      variantId: 'gid://shopify/ProductVariant/addon',
      price: {amount: '10.0', currencyCode: 'EUR'},
      availableForSale: true,
    };

    function renderWithAddon(available = true) {
      return render(
        <ProductForm
          productOptions={productOptions}
          selectedVariant={selectedVariant}
          customization={{
            ...customization,
            addon: {...addon, availableForSale: available},
          }}
        />,
      );
    }

    it('shows the piece price plus the charge on the dialog button', async () => {
      renderWithAddon();

      await openPersonalize();

      expect(
        screen.getByRole('button', {name: /Add personalized piece · €65\.00/}),
      ).toBeInTheDocument();
    });

    it('keeps the plain add to bag at the piece price, without the charge', () => {
      renderWithAddon();

      expect(lastLine()).not.toHaveProperty('attributes');
      expect(lastLine()).toMatchObject({merchandiseId: 'variant-gold'});
    });

    it('sends only the piece from the dialog; the server adds the charge', async () => {
      renderWithAddon();

      await openPersonalize();
      await userEvent.type(screen.getByLabelText('Engraving'), 'Ana');

      const inputs = mocks.cartInputs.mock.calls
        .filter(([, key]) => Boolean(key))
        .at(-1)?.[0] as {lines: unknown[]};
      expect(inputs.lines).toHaveLength(1);
    });

    it('blocks the personalized add while the charge cannot be sold', async () => {
      renderWithAddon(false);

      await openPersonalize();
      await userEvent.type(screen.getByLabelText('Engraving'), 'Ana');

      expect(
        screen.getByRole('button', {name: /Add personalized piece/}),
      ).toBeDisabled();
    });
  });
});
