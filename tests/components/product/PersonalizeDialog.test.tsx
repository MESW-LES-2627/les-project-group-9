import {useState} from 'react';
import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';
import {PersonalizeDialog} from '~/components/product/PersonalizeDialog';
import {
  customizationAttributes,
  initialCustomizationChoice,
  validateEngraving,
  type GemColorChoice,
} from '~/lib/customization';
import type {
  EngravingArea,
  PreviewImage,
} from '~/lib/customization-preview';
import type {MoneyAmount} from '~/lib/personalization';

type HarnessProps = {
  /** Engraving limit; null for a product with gem colours only. */
  maxLength?: number | null;
  gemColors?: GemColorChoice[];
  previewImage?: PreviewImage;
  engravingArea?: EngravingArea;
  fallbackImage?: PreviewImage | null;
  colorImages?: GemColorChoice[];
  variantColor?: string | null;
  price?: MoneyAmount | null;
  addonPrice?: MoneyAmount | null;
  canAdd?: boolean;
  adding?: boolean;
  onAdd?: () => void;
  onClose?: () => void;
  onEngravingChange?: (value: string) => void;
  onGemColorChange?: (value: string) => void;
};

function Harness({
  maxLength = 20,
  gemColors = [],
  previewImage,
  engravingArea,
  fallbackImage = null,
  colorImages,
  variantColor = null,
  price = {amount: '55.0', currencyCode: 'EUR'},
  addonPrice = null,
  canAdd = true,
  adding = false,
  onAdd = () => {},
  onClose = () => {},
  onEngravingChange = () => {},
  onGemColorChange = () => {},
}: HarnessProps) {
  const customization = {
    gemColors,
    engravingMaxLength: maxLength,
    previewImage,
    engravingArea,
    colorImages,
  };
  const [value, setValue] = useState(() =>
    initialCustomizationChoice(customization),
  );

  return (
    <PersonalizeDialog
      open
      onClose={onClose}
      customization={customization}
      value={value}
      engravingError={
        maxLength === null ? null : validateEngraving(maxLength, value.engraving)
      }
      hasChoice={customizationAttributes(customization, value).length > 0}
      onChange={(next) => {
        if (next.engraving !== value.engraving) onEngravingChange(next.engraving);
        if (next.gemColor !== value.gemColor) onGemColorChange(next.gemColor);
        setValue(next);
      }}
      price={price}
      addonPrice={addonPrice}
      fallbackImage={fallbackImage}
      variantColor={variantColor}
      productTitle="Aura bracelet"
      canAdd={canAdd}
      adding={adding}
      onAdd={onAdd}
    />
  );
}

function addButton() {
  return screen.getByRole('button', {name: /Add personalized piece/});
}

const gemColors = [
  {value: 'ruby', label: 'Ruby'},
  {value: 'sapphire', label: 'Sapphire'},
];

describe('PersonalizeDialog gem colours', () => {
  it('shows the gem colours above the engraving, with the first selected', () => {
    render(<Harness gemColors={gemColors} />);

    const dialog = screen.getByRole('dialog', {name: 'Personalize'});
    const gemGroup = within(dialog).getByRole('group', {name: 'Gem color'});
    const engraving = within(dialog).getByLabelText('Engraving');

    expect(within(gemGroup).getAllByRole('radio')).toHaveLength(2);
    expect(within(gemGroup).getByRole('radio', {name: 'Ruby'})).toBeChecked();
    expect(
      gemGroup.compareDocumentPosition(engraving) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('reports another gem colour when the shopper picks it', async () => {
    const onGemColorChange = vi.fn();
    render(
      <Harness gemColors={gemColors} onGemColorChange={onGemColorChange} />,
    );

    await userEvent.click(screen.getByRole('radio', {name: 'Sapphire'}));

    expect(screen.getByRole('radio', {name: 'Sapphire'})).toBeChecked();
    expect(onGemColorChange).toHaveBeenLastCalledWith('sapphire');
  });

  it('can add with a gem colour and no engraving', async () => {
    const onAdd = vi.fn();
    render(<Harness gemColors={gemColors} onAdd={onAdd} />);

    await userEvent.click(addButton());

    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it('shows only the gem colours on a product without engraving', () => {
    render(<Harness gemColors={gemColors} maxLength={null} />);

    expect(screen.getByRole('group', {name: 'Gem color'})).toBeInTheDocument();
    expect(screen.queryByLabelText('Engraving')).not.toBeInTheDocument();
    expect(addButton()).toBeEnabled();
  });

  it('blocks the add while the engraving is invalid, even with a gem colour', async () => {
    render(<Harness gemColors={gemColors} />);

    await userEvent.type(screen.getByLabelText('Engraving'), '<');

    expect(addButton()).toBeDisabled();
  });
});

const image = (name: string): PreviewImage => ({
  url: `https://cdn.example.com/${name}.jpg`,
  altText: null,
  width: 1000,
  height: 1000,
});

const area: EngravingArea = {
  x: 0.6,
  y: 0.65,
  width: 0.4,
  height: 0.1,
  rotate: -8,
};

describe('PersonalizeDialog preview photo', () => {
  const photoGems = [
    {value: 'ruby', label: 'Ruby', image: image('ruby')},
    {value: 'sapphire', label: 'Sapphire', image: image('sapphire')},
  ];

  function previewImg() {
    return screen.getByRole('img', {name: /personalization preview/});
  }

  it('shows the selected gem photo and switches it when another gem is picked', async () => {
    render(<Harness gemColors={photoGems} />);

    expect(previewImg()).toHaveAttribute('src', image('ruby').url);
    expect(previewImg()).toHaveAccessibleName(
      'Aura bracelet with Ruby, personalization preview',
    );

    await userEvent.click(screen.getByRole('radio', {name: 'Sapphire'}));

    expect(previewImg()).toHaveAttribute('src', image('sapphire').url);
  });

  it('falls back to the blank-plate image, then to the variant photo', () => {
    const {unmount} = render(
      <Harness previewImage={image('blank')} fallbackImage={image('variant')} />,
    );
    expect(previewImg()).toHaveAttribute('src', image('blank').url);
    unmount();

    render(<Harness fallbackImage={image('variant')} />);
    expect(previewImg()).toHaveAttribute('src', image('variant').url);
    expect(previewImg()).toHaveAccessibleName(
      'Aura bracelet, personalization preview',
    );
  });

  it('shows no photo when there is none', () => {
    render(<Harness />);

    expect(
      screen.queryByRole('img', {name: /personalization preview/}),
    ).not.toBeInTheDocument();
  });

  it('draws the engraving on the plate as the shopper types', async () => {
    const {container} = render(
      <Harness previewImage={image('blank')} engravingArea={area} />,
    );

    expect(
      container.ownerDocument.querySelector('[data-engraving-overlay]'),
    ).toBeNull();

    await userEvent.type(screen.getByLabelText('Engraving'), '10.04.2024');

    const overlay = document.querySelector('[data-engraving-overlay]');
    expect(overlay).toHaveTextContent('10.04.2024');
    expect(overlay).toHaveAttribute('aria-hidden', 'true');
  });

  it('does not draw an invalid engraving', async () => {
    render(<Harness previewImage={image('blank')} engravingArea={area} />);

    await userEvent.type(screen.getByLabelText('Engraving'), 'Ana<');

    expect(document.querySelector('[data-engraving-overlay]')).toBeNull();
  });

  it('shows the blank photo of the selected variant colour and draws the letter on it', async () => {
    render(
      <Harness
        maxLength={1}
        engravingArea={area}
        fallbackImage={image('silver-with-sample-letter')}
        colorImages={[
          {value: 'gold', label: 'Gold', image: image('gold-blank')},
          {value: 'silver', label: 'Silver', image: image('silver-blank')},
        ]}
        variantColor="Silver"
      />,
    );

    expect(previewImg()).toHaveAttribute('src', image('silver-blank').url);

    await userEvent.type(screen.getByLabelText('Engraving'), 'M');

    expect(document.querySelector('[data-engraving-overlay]')).toHaveTextContent(
      'M',
    );
  });

  it('keeps the engraving preview line laid out while empty, so typing does not resize the dialog', async () => {
    render(<Harness />);

    const preview = document.querySelector('[data-engraving-preview]');
    expect(preview).toHaveAttribute('aria-hidden', 'true');
    expect(preview).toHaveClass('invisible');

    await userEvent.type(screen.getByLabelText('Engraving'), 'A');

    expect(preview).not.toHaveAttribute('aria-hidden');
    expect(preview).not.toHaveClass('invisible');
    expect(preview).toHaveTextContent('A');
  });

  it('draws nothing when the product has no engraving area', async () => {
    render(<Harness previewImage={image('blank')} />);

    await userEvent.type(screen.getByLabelText('Engraving'), 'Ana');

    expect(document.querySelector('[data-engraving-overlay]')).toBeNull();
  });
});

describe('PersonalizeDialog', () => {
  it('opens as a dialog with one engraving row and its editor', () => {
    render(<Harness />);

    expect(screen.getByRole('dialog', {name: 'Personalize'})).toBeInTheDocument();
    expect(screen.getByText('Optional')).toBeInTheDocument();
    expect(screen.getByLabelText('Engraving')).toHaveAttribute(
      'placeholder',
      'Type your engraving',
    );
    expect(screen.getByText('0/20')).toBeInTheDocument();
  });

  it('shows the price on the add button', () => {
    render(<Harness />);

    expect(addButton()).toHaveTextContent('Add personalized piece · €55.00');
  });

  it('leaves the price out when there is none', () => {
    render(<Harness price={null} />);

    expect(addButton()).toHaveTextContent(/^Add personalized piece$/);
  });

  it('adds only once an engraving is typed', async () => {
    const onAdd = vi.fn();
    render(<Harness onAdd={onAdd} />);

    expect(addButton()).toBeDisabled();

    await userEvent.type(screen.getByLabelText('Engraving'), 'Ana');
    await userEvent.click(addButton());

    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it('stays disabled while the piece cannot be added', async () => {
    render(<Harness canAdd={false} />);

    await userEvent.type(screen.getByLabelText('Engraving'), 'Ana');

    expect(addButton()).toBeDisabled();
  });

  it('shows the adding state', () => {
    render(<Harness adding />);

    expect(screen.getByRole('button', {name: /Adding/})).toBeInTheDocument();
  });

  it('closes from the close button and with Escape', async () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);

    const dialog = screen.getByRole('dialog');
    await userEvent.click(
      within(dialog).getByRole('button', {name: 'Close dialog'}),
    );
    await userEvent.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('adapts the copy and singular error for a one-character product', async () => {
    render(<Harness maxLength={1} />);

    const input = screen.getByLabelText('Engraving');
    expect(input).toHaveAttribute('placeholder', 'One character');
    expect(screen.getByText('0/1')).toBeInTheDocument();

    await userEvent.type(input, 'AB');

    expect(
      screen.getByText('Engraving can be up to 1 character.'),
    ).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(addButton()).toBeDisabled();
  });

  it('shows the shopper text in the preview without changing case', async () => {
    render(<Harness />);

    await userEvent.type(screen.getByLabelText('Engraving'), 'Ana Maria');

    expect(screen.getByText('Preview')).toBeInTheDocument();
    expect(screen.getAllByText(/Ana Maria/).length).toBeGreaterThan(0);
    expect(screen.getByText('9/20')).toBeInTheDocument();
  });

  it('does not truncate over-limit text and explains the error', async () => {
    const onEngravingChange = vi.fn();
    render(<Harness maxLength={5} onEngravingChange={onEngravingChange} />);

    const input = screen.getByLabelText('Engraving');
    expect(input).not.toHaveAttribute('maxLength');

    await userEvent.type(input, 'Anabel');

    expect(input).toHaveValue('Anabel');
    expect(screen.getByText('6/5')).toBeInTheDocument();
    expect(
      screen.getByText('Engraving can be up to 5 characters.'),
    ).toBeInTheDocument();
    expect(onEngravingChange).toHaveBeenLastCalledWith('Anabel');
    expect(addButton()).toBeDisabled();
  });

  it('explains disallowed characters', async () => {
    render(<Harness />);

    await userEvent.type(screen.getByLabelText('Engraving'), '<');

    expect(
      screen.getByText(
        'Use letters, numbers, spaces and simple punctuation only.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Engraving')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('trims and normalizes spaces for the preview and counter', async () => {
    render(<Harness />);

    const input = screen.getByLabelText('Engraving');
    await userEvent.type(input, '  Ana  Maria  ');

    expect(screen.getByText('9/20')).toBeInTheDocument();

    await userEvent.tab();
    expect(input).toHaveValue('Ana Maria');
  });
});

describe('PersonalizeDialog personalization charge', () => {
  it('shows the charge as its own row and the total on the button', () => {
    render(
      <Harness
        price={{amount: '65.00', currencyCode: 'EUR'}}
        addonPrice={{amount: '10.0', currencyCode: 'EUR'}}
      />,
    );

    const row = document.querySelector('[data-personalization-charge]');
    expect(row).toHaveTextContent('Personalization');
    expect(row).toHaveTextContent('+€10');
    expect(addButton()).toHaveTextContent('Add personalized piece · €65.00');
  });

  it('shows no charge row when personalization is free', () => {
    render(<Harness />);

    expect(document.querySelector('[data-personalization-charge]')).toBeNull();
  });
});
