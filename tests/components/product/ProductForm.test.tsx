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

/** A genuine colour option (not all metals), shown as round swatches. */
const colourOptions = [
  {
    name: 'Color',
    optionValues: [
      {
        name: 'Blue',
        handle: 'necklace',
        variantUriQuery: 'Color=Blue',
        selected: true,
        available: true,
        exists: true,
        isDifferentProduct: false,
        swatch: {color: '#3a6ea5'},
      },
      {
        name: 'Pink',
        handle: 'necklace',
        variantUriQuery: 'Color=Pink',
        selected: false,
        available: true,
        exists: true,
        isDifferentProduct: false,
        swatch: {color: '#c2577f', image: {previewImage: {url: '/pink.jpg'}}},
      },
    ],
  },
] as MappedProductOptions[];

describe('ProductForm option radio groups (US-079)', () => {
  it('shows a Gold/Silver colour option as a labelled Material group', () => {
    renderForm();

    const group = screen.getByRole('group', {name: /Material/});
    expect(within(group).getByRole('radio', {name: 'Gold'})).toBeChecked();
    expect(within(group).getByRole('radio', {name: 'Silver'})).not.toBeChecked();
  });

  it('navigates to the selected variant in place when a value is picked', async () => {
    renderForm();

    await userEvent.click(screen.getByRole('radio', {name: 'Silver'}));

    expect(mocks.navigate).toHaveBeenCalledWith('?Color=Silver', {
      replace: true,
      preventScrollReset: true,
    });
  });

  it('keeps the review list state when the variant changes (US-061)', async () => {
    window.history.replaceState({}, '', '/?Color=Gold&review_sort=highest&review_rating=5&review_page=2');
    try {
      renderForm();
      await userEvent.click(screen.getByRole('radio', {name: 'Silver'}));
      expect(mocks.navigate).toHaveBeenCalledWith(
        '?Color=Silver&review_sort=highest&review_rating=5&review_page=2',
        {replace: true, preventScrollReset: true},
      );
    } finally {
      window.history.replaceState({}, '', '/');
    }
  });

  it('does not navigate when the already selected value is picked', async () => {
    renderForm();

    await userEvent.click(screen.getByRole('radio', {name: 'Gold'}));

    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('moves between values with the arrow keys, one tab stop for the group', async () => {
    const user = userEvent.setup();
    renderForm();

    await user.tab();
    expect(screen.getByRole('radio', {name: 'Gold'})).toHaveFocus();
    await user.keyboard('{ArrowRight}');

    expect(mocks.navigate).toHaveBeenCalledWith('?Color=Silver', {
      replace: true,
      preventScrollReset: true,
    });
  });

  it('paints the material dot with the Shopify swatch colour when no image exists', () => {
    renderForm();

    const dot = screen
      .getByRole('radio', {name: 'Silver'})
      .closest('label')
      ?.querySelector('[data-thumb-source="dot"] span');
    expect(dot).toHaveStyle({backgroundColor: '#c0c0c0'});
  });

  it('uses the Shopify swatch image as the material thumbnail, decorative', () => {
    const optionsWithImage = [
      {
        ...productOptions[0],
        optionValues: productOptions[0].optionValues.map((value) =>
          value.name === 'Silver'
            ? {...value, swatch: {color: '#c0c0c0', image: {previewImage: {url: '/silver.jpg'}}}}
            : value,
        ),
      },
    ] as MappedProductOptions[];

    render(<ProductForm productOptions={optionsWithImage} selectedVariant={selectedVariant} />);

    const label = screen.getByRole('radio', {name: 'Silver'}).closest('label') as HTMLElement;
    const thumb = label.querySelector('img');
    expect(thumb).toHaveAttribute('src', '/silver.jpg');
    expect(thumb).toHaveAttribute('alt', '');
    expect(thumb).toHaveAttribute('data-thumb-source', 'swatch');
    expect(label).toHaveTextContent('Silver');
  });

  it('keeps a genuine colour option as round swatches named by colour', () => {
    render(<ProductForm productOptions={colourOptions} selectedVariant={selectedVariant} />);

    const group = screen.getByRole('group', {name: /Color/});
    expect(within(group).getByRole('radio', {name: 'Blue'})).toBeChecked();
    const swatch = (name: string) =>
      screen.getByRole('radio', {name}).closest('label')?.querySelector('[data-swatch]');
    expect(swatch('Blue')).toHaveStyle({backgroundColor: '#3a6ea5'});
    expect(swatch('Pink')).toHaveStyle({backgroundImage: 'url(/pink.jpg)'});
  });

  it('keeps a sold-out value selectable and says it is sold out', async () => {
    const soldOut = [
      {
        ...colourOptions[0],
        optionValues: colourOptions[0].optionValues.map((value) =>
          value.name === 'Pink' ? {...value, available: false} : value,
        ),
      },
    ] as MappedProductOptions[];

    render(<ProductForm productOptions={soldOut} selectedVariant={selectedVariant} />);

    const pink = screen.getByRole('radio', {name: 'Pink (sold out)'});
    expect(pink).toBeEnabled();
    await userEvent.click(pink);
    expect(mocks.navigate).toHaveBeenCalledWith('?Color=Pink', expect.anything());
  });

  it('disables only a value that exists in no variant', () => {
    const missing = [
      {
        ...colourOptions[0],
        optionValues: colourOptions[0].optionValues.map((value) =>
          value.name === 'Pink' ? {...value, exists: false, available: false} : value,
        ),
      },
    ] as MappedProductOptions[];

    render(<ProductForm productOptions={missing} selectedVariant={selectedVariant} />);

    expect(screen.getByRole('radio', {name: 'Pink'})).toBeDisabled();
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

  it('shows the only material as selected, with its name', () => {
    render(
      <ProductForm
        productOptions={singleValue('Cor', 'Gold')}
        selectedVariant={selectedVariant}
      />,
    );

    expect(screen.getByRole('group', {name: /Material/})).toBeInTheDocument();
    expect(screen.getByRole('radio', {name: 'Gold'})).toBeChecked();
  });

  it('shows the only colour as a selected swatch with its option name', () => {
    render(
      <ProductForm
        productOptions={singleValue('Cor', 'Azul')}
        selectedVariant={selectedVariant}
      />,
    );

    expect(screen.getByText('Cor')).toBeInTheDocument();
    expect(screen.getByRole('radio', {name: 'Azul'})).toBeChecked();
  });

  it('does not navigate when the only value is picked', async () => {
    render(
      <ProductForm
        productOptions={singleValue('Color', 'Gold')}
        selectedVariant={selectedVariant}
      />,
    );

    await userEvent.click(screen.getByRole('radio', {name: 'Gold'}));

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
    expect(screen.queryByRole('radio', {name: 'M'})).not.toBeInTheDocument();
  });
});

describe('ProductForm actions (US-079)', () => {
  const customization = {gemColors: [{value: 'ruby', label: 'Ruby'}], engravingMaxLength: 10};
  const tryOn = {key: 'try-on', node: <button type="button">Try on</button>};
  const fittingRoom = {key: 'fitting-room', node: <button type="button">Add to fitting room</button>};

  function secondary() {
    return document.querySelector<HTMLElement>('[data-secondary-actions]');
  }

  it('shows only Add to bag when there is no secondary action', () => {
    renderForm();
    expect(screen.getByRole('button', {name: 'Add to bag'})).toBeInTheDocument();
    expect(secondary()).toBeNull();
  });

  it('gives a single secondary action the full width', () => {
    render(
      <ProductForm productOptions={productOptions} selectedVariant={selectedVariant} customization={customization} />,
    );
    expect(secondary()).toHaveAttribute('data-secondary-actions', '1');
    expect(secondary()).toHaveClass('grid-cols-1');
  });

  it('puts two secondary actions in two equal columns', () => {
    render(
      <ProductForm
        productOptions={productOptions}
        selectedVariant={selectedVariant}
        secondaryActions={[tryOn, fittingRoom]}
      />,
    );
    expect(secondary()).toHaveAttribute('data-secondary-actions', '2');
    expect(secondary()).toHaveClass('grid-cols-2');
    expect(within(secondary() as HTMLElement).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Try on',
      'Add to fitting room',
    ]);
  });

  it('gives Personalize its own row when there are three actions', () => {
    render(
      <ProductForm
        productOptions={productOptions}
        selectedVariant={selectedVariant}
        customization={customization}
        secondaryActions={[tryOn, fittingRoom]}
      />,
    );
    const cells = [...(secondary() as HTMLElement).children];
    expect(cells).toHaveLength(3);
    expect(cells[0]).toHaveClass('col-span-2');
    expect(within(cells[0] as HTMLElement).getByRole('button', {name: 'Personalize'})).toBeInTheDocument();
    expect(cells[1]).not.toHaveClass('col-span-2');
  });

  it('keeps the secondary actions outlined and at least 48px high', () => {
    render(
      <ProductForm productOptions={productOptions} selectedVariant={selectedVariant} customization={customization} />,
    );
    const personalize = screen.getByRole('button', {name: 'Personalize'});
    expect(personalize.className).toContain('border');
    expect(personalize.className).toContain('min-h-[48px]');
    expect(personalize.className).not.toContain('bg-primary');
  });

  it('places the favourite beside Add to bag and hands the Add to bag button to the page', () => {
    const ref = {current: null as HTMLButtonElement | null};
    render(
      <ProductForm
        productOptions={productOptions}
        selectedVariant={selectedVariant}
        addButtonRef={ref as React.RefObject<HTMLButtonElement>}
        besideAdd={<button type="button">Favourite</button>}
      />,
    );
    const add = screen.getByRole('button', {name: 'Add to bag'});
    expect(ref.current).toBe(add);
    const row = add.closest('[data-product-actions] > div') as HTMLElement;
    expect(within(row).getByRole('button', {name: 'Favourite'})).toBeInTheDocument();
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

  it('shows Personalize after add to bag, with the actions, and no choices on the page', () => {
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
    // Gem colours stay in the dialog: the page's only radios are the product options.
    expect(screen.queryByRole('radio', {name: 'Ruby'})).not.toBeInTheDocument();
    expect(screen.queryByRole('radio', {name: 'Sapphire'})).not.toBeInTheDocument();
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
