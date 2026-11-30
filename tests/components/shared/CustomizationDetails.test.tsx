import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {CustomizationDetails} from '~/components/shared/CustomizationDetails';

describe('CustomizationDetails', () => {
  it('lists the gem colour and engraving with labels, in a fixed order', () => {
    render(
      <CustomizationDetails
        attributes={[
          {key: 'Engraving', value: 'Ana'},
          {key: 'Gem color', value: 'Ruby'},
        ]}
      />,
    );

    const terms = screen.getAllByRole('term').map((term) => term.textContent);
    expect(terms).toEqual(['Gem color', 'Engraving']);
    expect(screen.getByText('Ruby')).toBeInTheDocument();
    expect(screen.getByText('Ana')).toBeInTheDocument();
  });

  it('keeps the case of the engraving', () => {
    render(<CustomizationDetails attributes={[{key: 'Engraving', value: 'aNa'}]} />);

    expect(screen.getByText('aNa')).toBeInTheDocument();
  });

  it('renders nothing without customization attributes', () => {
    const {container} = render(
      <CustomizationDetails
        attributes={[
          {key: 'Gift note', value: 'Hi'},
          {key: 'Engraving', value: null},
        ]}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing for missing attributes', () => {
    const {container} = render(<CustomizationDetails attributes={null} />);

    expect(container).toBeEmptyDOMElement();
  });
});
