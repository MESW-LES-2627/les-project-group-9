import {useState} from 'react';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';
import {ProductCustomization} from '~/components/product/ProductCustomization';
import {
  initialCustomizationChoice,
  type CustomizationChoice,
  type ProductCustomization as Customization,
} from '~/lib/customization';

const gemColors = [
  {value: 'ruby', label: 'Ruby'},
  {value: 'sapphire', label: 'Sapphire'},
];

function Harness({
  customization,
  onChange = () => {},
}: {
  customization: Customization;
  onChange?: (value: CustomizationChoice) => void;
}) {
  const [value, setValue] = useState(() =>
    initialCustomizationChoice(customization),
  );

  return (
    <ProductCustomization
      customization={customization}
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

describe('ProductCustomization', () => {
  it('offers only the allowed gem colors, with the first selected', () => {
    render(<Harness customization={{gemColors, engravingMaxLength: null}} />);

    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect(screen.getByRole('radio', {name: 'Ruby'})).toBeChecked();
    expect(screen.queryByLabelText('Engraving')).not.toBeInTheDocument();
  });

  it('reports another allowed gem color when the shopper picks it', async () => {
    const onChange = vi.fn();
    render(
      <Harness
        customization={{gemColors, engravingMaxLength: null}}
        onChange={onChange}
      />,
    );

    await userEvent.click(screen.getByRole('radio', {name: 'Sapphire'}));

    expect(screen.getByRole('radio', {name: 'Sapphire'})).toBeChecked();
    expect(screen.getByRole('radio', {name: 'Ruby'})).not.toBeChecked();
    expect(onChange).toHaveBeenLastCalledWith({
      gemColor: 'sapphire',
      engraving: '',
    });
  });

  it('renders nothing when the product has no gem colors', () => {
    const {container} = render(
      <Harness customization={{gemColors: [], engravingMaxLength: 20}} />,
    );

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByLabelText('Engraving')).not.toBeInTheDocument();
  });

  it('never renders the engraving, even when gem colors are shown', () => {
    render(<Harness customization={{gemColors, engravingMaxLength: 20}} />);

    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect(screen.queryByLabelText('Engraving')).not.toBeInTheDocument();
  });

  it('shows a gem with a swatch as its picture, keeping the name accessible', async () => {
    const {container} = render(
      <Harness
        customization={{
          gemColors: [
            {
              value: 'emerald',
              label: 'Emerald',
              swatch: {url: 'https://cdn.example.com/emerald.png'},
            },
            {value: 'ruby', label: 'Ruby'},
          ],
          engravingMaxLength: null,
        }}
      />,
    );

    const emerald = screen.getByRole('radio', {name: 'Emerald'});
    expect(emerald).toBeChecked();
    expect(emerald.closest('label')?.querySelector('img')).toHaveAttribute(
      'src',
      'https://cdn.example.com/emerald.png',
    );
    // The gem without a swatch falls back to its visible name.
    const ruby = screen.getByRole('radio', {name: 'Ruby'});
    expect(ruby.closest('label')?.querySelector('img')).toBeNull();
    expect(container.querySelector('legend')).toHaveTextContent('Emerald');

    await userEvent.click(ruby);

    expect(ruby).toBeChecked();
    expect(container.querySelector('legend')).toHaveTextContent('Ruby');
  });
});
